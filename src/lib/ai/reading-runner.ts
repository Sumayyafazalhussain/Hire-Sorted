import { askAi } from "@/lib/inbox-api";
import type { Hold, Progress, ReadingAnswer } from "./readings";

// Keeps reading CVs with AI going while HireSorted is open in the browser. It
// asks the server for a few CVs at a time until nothing is left. The list is
// in the database and each CV is given out once, so closing the page loses
// nothing and a second tab never reads a CV twice.

export type ReadingState = {
  /** Null when nothing is being read. */
  progress: Progress | null;
  /** Why everything waits, or null if it doesn't. Undefined until the server was asked. */
  hold: Hold | null | undefined;
  /** The server can't be reached. */
  offline: string | null;
};

export const NOT_READING: ReadingState = { progress: null, hold: undefined, offline: null };

/** The least time between two reloads of the list on screen. */
const RELOAD_MS = 4000;

export class ReadingRunner {
  private state = NOT_READING;
  private readonly listeners = new Set<() => void>();
  private onChanged: () => void = () => {};
  private onFinished: (done: Progress) => void = () => {};
  private wakeUp: (() => void) | null = null;
  private stopped = true;
  private busy = false;
  private again = false;
  private now = false;
  private seen = 0;
  private reloadedAt = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getState = () => this.state;

  /** Called when the app opens with a key, and when another key is saved. It only goes on with what's still waiting. */
  start(on: { changed: () => void; finished: (done: Progress) => void }) {
    this.onChanged = on.changed;
    this.onFinished = on.finished;
    this.stopped = false;
    this.wake();
  }

  stop() {
    this.stopped = true;
    this.wakeUp?.();
    this.set(NOT_READING);
  }

  /** There may be new CVs to read. */
  wake() {
    if (!this.stopped) void this.run();
  }

  /** For "Try again now" while everything waits. */
  tryNow() {
    this.now = true;
    this.wake();
  }

  private set(state: ReadingState) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  private take({ progress, hold }: ReadingAnswer, opened: boolean) {
    const last = this.state.progress;
    const isOver = progress.left === 0;
    this.set({ progress: isOver ? null : progress, hold: isOver || opened ? undefined : (hold ?? null), offline: null });
    // Show the new details in the list behind it, but not after every single one.
    const finished = progress.read + progress.failed;
    if (isOver ? last : finished !== this.seen && Date.now() - this.reloadedAt > RELOAD_MS) {
      this.seen = finished;
      this.reloadedAt = Date.now();
      this.onChanged();
    }
    if (isOver && last) this.onFinished(last);
  }

  private wait(seconds: number): Promise<void> {
    if (this.again || this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.wakeUp = null;
        resolve();
      };
      const timer = setTimeout(done, seconds * 1000);
      this.wakeUp = done;
    });
  }

  private async run() {
    if (this.busy) {
      // It's already going. Don't let it wait or stop now.
      this.again = true;
      this.wakeUp?.();
      return;
    }
    this.busy = true;
    let failures = 0;
    try {
      while (!this.stopped) {
        this.again = false;
        // First only ask how many there are, so the page shows it while they're read.
        const opened = this.state.progress === null;
        const now = this.now && !opened;
        if (now) this.now = false;
        const result = await askAi<ReadingAnswer>("next", { now, opened });
        if (this.stopped) return;

        if (!result.answer || !result.progress) {
          failures++;
          // Logged out, or invented data was switched on. Asking again won't help.
          const isOver = result.status === 401 || result.status === 409;
          if (this.state.progress) this.set({ ...this.state, offline: result.error ?? null });
          else if (failures >= 3) return;
          if (isOver) return;
          await this.wait(Math.min(60, 4 * 2 ** (failures - 1)));
          continue;
        }

        failures = 0;
        if (result.answer === "no-key") {
          // Someone removed it meanwhile.
          this.set(NOT_READING);
          this.onChanged();
          return;
        }
        this.take(result as ReadingAnswer, opened);

        if (result.answer === "more") continue;
        if (result.answer === "busy") await this.wait(4);
        else if (result.answer === "held" && result.hold?.seconds != null) await this.wait(Math.min(120, Math.max(2, result.hold.seconds + 1)));
        // Nothing left, or only a person can help: a new key, or "Try again now".
        else if (!this.again) {
          this.now = false;
          return;
        }
      }
    } finally {
      this.busy = false;
      // Stopped and started again meanwhile, for example with a new key.
      if (this.again && !this.stopped) void this.run();
    }
  }
}
