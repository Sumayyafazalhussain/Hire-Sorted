import { askCvs } from "@/lib/inbox-api";
import type { HoldReason, ImportProgress, NextAnswer, UploadLink } from "./imports";

// Keeps imports and uploads going while HireSorted is open in the browser. It
// asks the server for a few CVs at a time until nothing is left. The list
// itself is in the database, so closing the page loses nothing: the next page
// that opens goes on from there. It isn't part of one screen, so it carries
// on while someone moves between them.

/** Files on their way to the storage, from this page. */
type Sending = { total: number; sent: number; failed: number; active: boolean };

export type ShownImport = ImportProgress & {
  /** Nothing more will happen to it. */
  over: boolean;
  /** Cancel was pressed here, and the last group is still finishing. */
  stopping: boolean;
  /** Only for an upload from this page. */
  sending: Sending | null;
};

/**
 * How an import or upload ended. "Finished" alone would sound as if the CVs
 * were saved, so it matters whether any were. A file that was already there
 * counts as saved.
 */
export function endingOf({ cancelled, counts }: ShownImport): "stopped" | "saved" | "failed" | "nothing" {
  if (cancelled) return "stopped";
  if (counts.imported || counts.merged || counts["same-file"]) return "saved";
  return counts.failed ? "failed" : "nothing";
}

export type RunnerState = {
  imports: ShownImport[];
  /** Why everything waits, if it does. */
  hold: HoldReason | null;
  /** The server can't be reached. */
  offline: string | null;
  /** Unfinished uploads that were removed after a day. */
  removed: number;
};

export const NOTHING: RunnerState = { imports: [], hold: null, offline: null, removed: 0 };

/** How many files are sent at the same time. */
const AT_ONCE = 3;
/** The least time between two reloads of the lists on screen. */
const RELOAD_MS = 4000;

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type FileToSend = { file: File; /** What it really is, from its content. */ type: string };

export class ImportRunner {
  private state = NOTHING;
  private latest: ImportProgress[] = [];
  /** Started here, but the server hasn't said anything about them yet. */
  private readonly fresh = new Map<string, ImportProgress>();
  private readonly listeners = new Set<() => void>();
  /** Imports to hear about after they've finished too. */
  private readonly watch = new Set<string>();
  /** Imports whose end was already told. */
  private readonly told = new Set<string>();
  private readonly stopping = new Set<string>();
  private readonly sends = new Map<string, Sending>();

  private onChanged: () => void = () => {};
  private onFinished: (done: ShownImport) => void = () => {};
  private wake: (() => void) | null = null;
  private stopped = true;
  private busy = false;
  private again = false;
  private now = false;
  private opened = true;
  private finished = 0;
  private reloadedAt = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getState = () => this.state;

  /** Called when the app opens. Goes on with anything that was still waiting. */
  start(on: { changed: () => void; finished: (done: ShownImport) => void }) {
    this.onChanged = on.changed;
    this.onFinished = on.finished;
    this.stopped = false;
    void this.run();
  }

  stop() {
    this.stopped = true;
    this.wake?.();
  }

  async startImport(job: string, emails: string[]): Promise<{ error?: string; nothing?: boolean }> {
    const result = await askCvs<{ import: string; total: number; nothing: boolean }>("import", { job, emails });
    if (result.import) {
      this.begin({ id: result.import, source: "inbox", jobId: job, total: result.total ?? emails.length, uploading: 0 });
      this.onChanged();
    }
    // Something may be going on already, started in another tab.
    void this.run();
    return result.import ? {} : { error: result.error, nothing: result.nothing };
  }

  async startUpload(job: string | null, files: FileToSend[]): Promise<{ error?: string }> {
    const result = await askCvs<{ import: string; links: UploadLink[] }>("upload", { job, files: files.map(({ file }) => file.name) });
    const { import: id, links } = result;
    if (!id || !links) return { error: result.error ?? "The upload couldn’t start. Try again in a minute." };
    this.sends.set(id, { total: files.length, sent: 0, failed: 0, active: true });
    this.begin({ id, source: "upload", jobId: job, total: files.length, uploading: files.length });
    void this.run();
    void this.sendFiles(id, files, links);
    return {};
  }

  async cancel(id: string): Promise<{ error?: string }> {
    this.stopping.add(id);
    this.note(id, { active: false });
    const result = await askCvs<{ imports: ImportProgress[] }>("cancel", { imports: [id] });
    if (!result.imports) this.stopping.delete(id);
    this.show();
    void this.run();
    return { error: result.imports ? undefined : result.error };
  }

  /** For the button on a waiting import. */
  tryNow() {
    this.now = true;
    void this.run();
  }

  dismiss(id: string) {
    this.watch.delete(id);
    this.fresh.delete(id);
    this.latest = this.latest.filter((i) => i.id !== id);
    this.show();
  }

  dismissRemoved() {
    this.set({ removed: 0 });
  }

  /** Whether closing the page now would lose files that are still being sent. */
  isSending() {
    return [...this.sends.values()].some((s) => s.active);
  }

  // -------------------------------------------------------------------------

  private set(change: Partial<RunnerState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  /** Shows the progress bar right away, at 0. */
  private begin(started: Pick<ImportProgress, "id" | "source" | "jobId" | "total" | "uploading">) {
    this.watch.add(started.id);
    this.fresh.set(started.id, {
      ...started,
      state: "running",
      cancelled: false,
      heldFor: null,
      finished: 0,
      stopped: 0,
      newPeople: 0,
      counts: {},
      joined: [],
      problems: [],
    });
    this.latest = [...this.latest.filter((i) => i.id !== started.id), this.fresh.get(started.id)!];
    this.show();
  }

  /** A file that couldn't be sent never arrives, so its upload doesn't wait for it. */
  private isOver(i: ImportProgress): boolean {
    if (i.state !== "running") return true;
    const mine = this.sends.get(i.id);
    return Boolean(mine && !mine.active && i.uploading <= mine.failed && i.finished + i.stopped + i.uploading >= i.total);
  }

  private show() {
    this.set({
      imports: this.latest.map((i) => ({
        ...i,
        over: this.isOver(i),
        stopping: (i.cancelled || this.stopping.has(i.id)) && !this.isOver(i),
        sending: this.sends.get(i.id) ?? null,
      })),
    });
  }

  private note(id: string, change: Partial<Sending>) {
    const old = this.sends.get(id);
    if (!old) return;
    this.sends.set(id, { ...old, ...change });
    this.show();
  }

  private take(imports: ImportProgress[]) {
    for (const { id } of imports) this.fresh.delete(id);
    // This answer may be older than an import that was just started.
    this.latest = [...imports, ...this.fresh.values()];
    this.show();
    let ended = false;
    for (const i of this.state.imports) {
      if (!i.over) {
        this.watch.add(i.id);
      } else if (!this.told.has(i.id)) {
        this.told.add(i.id);
        ended = true;
        this.onFinished(i);
      }
    }
    // Show new people on the lists behind it, but not after every single one.
    const finished = imports.reduce((sum, i) => sum + i.finished + i.stopped, 0);
    if (ended || (finished !== this.finished && Date.now() - this.reloadedAt > RELOAD_MS)) {
      this.finished = finished;
      this.reloadedAt = Date.now();
      this.onChanged();
    }
  }

  private wait(seconds: number): Promise<void> {
    if (this.again || this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
      const timer = setTimeout(done, seconds * 1000);
      this.wake = done;
    });
  }

  private async run() {
    if (this.busy) {
      // It's already going. Don't let it wait or stop now.
      this.again = true;
      this.wake?.();
      return;
    }
    this.busy = true;
    let failures = 0;
    try {
      while (!this.stopped) {
        this.again = false;
        const { opened, now } = this;
        this.now = false;
        const result = await askCvs<NextAnswer>("next", {
          sending: [...this.sends].filter(([, s]) => s.active).map(([id]) => id).slice(-20),
          watch: [...this.watch].slice(-20),
          now,
          opened,
        });
        if (this.stopped) return;

        if (!result.answer || !result.imports) {
          failures++;
          const known = this.state.imports.some((i) => !i.over) || this.isSending();
          // Logged out, or invented data was switched on. Asking again won't help.
          if (result.status === 401 || result.status === 409) {
            if (known) this.set({ offline: result.error ?? null });
            return;
          }
          if (known) this.set({ offline: result.error ?? null });
          else if (failures >= 3) return;
          await this.wait(Math.min(60, 4 * 2 ** (failures - 1)));
          continue;
        }

        failures = 0;
        this.opened = false;
        this.set({
          offline: null,
          hold: result.answer === "held" ? (result.reason ?? "ours") : null,
          removed: this.state.removed + (result.removed ?? 0),
        });
        this.take(result.imports);

        if (result.answer === "more") continue;
        if (result.answer === "busy") await this.wait(3);
        else if (result.answer === "held") await this.wait(Math.min(60, Math.max(2, (result.seconds ?? 30) + 1)));
        else if (this.isSending()) await this.wait(20);
        // Another window is still sending files.
        else if (this.state.imports.some((i) => !i.over)) await this.wait(5);
        else if (!this.again) return;
      }
    } finally {
      this.busy = false;
    }
  }

  private async sendFiles(id: string, files: FileToSend[], links: UploadLink[]) {
    let next = 0;
    const isActive = () => this.sends.get(id)?.active === true;
    const worker = async () => {
      while (next < links.length && isActive()) {
        const n = next++;
        const sent = await sendFile(links[n], files[n], isActive);
        const now = this.sends.get(id)!;
        this.note(id, sent ? { sent: now.sent + 1 } : { failed: now.failed + 1 });
        // It has arrived, so the server can check it.
        if (sent) void this.run();
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    this.note(id, { active: false });
    void this.run();
  }
}

/** Sends one file straight to the private storage, with the link made for it. */
async function sendFile(link: UploadLink, { file, type }: FileToSend, isActive: () => boolean): Promise<boolean> {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/upload/sign/cv-files/${link.path}?token=${encodeURIComponent(link.token)}`;
  for (let i = 0; i < 3 && isActive(); i++) {
    if (i > 0) await later(i * 2000);
    try {
      const response = await fetch(url, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body: file });
      if (response.ok) return true;
      const { statusCode, error } = (await response.json().catch(() => ({}))) as { statusCode?: string; error?: string };
      // It arrived the first time, only the answer got lost.
      if (statusCode === "409" || error === "Duplicate") return true;
      if (response.status < 500 && response.status !== 429) return false;
    } catch {
      // Offline for a moment, or the file was moved. Try again.
    }
  }
  return false;
}
