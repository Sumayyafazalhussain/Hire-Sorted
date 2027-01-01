import { askAi } from "@/lib/inbox-api";
import type { Hold, Progress } from "./readings";
import { scoringTotal, whenText, type JobProgress, type NextAnswer } from "./scores";

// Keeps the AI's work going while HireSorted is open in the browser: first
// reading CVs, then scoring people for their jobs. It asks the server for a
// few at a time until nothing is left. Both lists are in the database and
// each line is given out once, so closing the page loses nothing and a second
// tab never pays twice.

/** Why everything waits. `when` is when it goes on by itself, such as "at 13:05", by the clock of this computer. */
export type HoldUntil = Hold & { when: string | null };

export type ReadingState = {
  /** Null when nothing is being read. */
  progress: Progress | null;
  /** Why everything waits, or null if it doesn't. Undefined until the server was asked. */
  hold: HoldUntil | null | undefined;
  /** The jobs with people who still have to be scored. */
  scoring: JobProgress[];
  scoreHold: HoldUntil | null | undefined;
  /** The server can't be reached. */
  offline: string | null;
};

export const NOT_READING: ReadingState = { progress: null, hold: undefined, scoring: [], scoreHold: undefined, offline: null };

function until(hold: Hold | undefined): HoldUntil | null {
  if (!hold) return null;
  const now = new Date();
  return { ...hold, when: hold.seconds === null ? null : whenText(new Date(now.getTime() + hold.seconds * 1000), now) };
}

/** The least time between two reloads of the list on screen. */
const RELOAD_MS = 4000;

export class ReadingRunner {
  private state = NOT_READING;
  private readonly listeners = new Set<() => void>();
  private onChanged: () => void = () => {};
  private onFinished: (done: Progress) => void = () => {};
  private onScored: (done: JobProgress[]) => void = () => {};
  private wakeUp: (() => void) | null = null;
  private stopped = true;
  private busy = false;
  private again = false;
  private now = false;
  private asked = false;
  private seen = "";
  /** The jobs people were scored for since the start. */
  private scored = new Map<string, JobProgress>();
  private reloadedAt = 0;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getState = () => this.state;

  /** Called when the app opens with a key, and when another key is saved. It only goes on with what's still waiting. */
  start(on: { changed: () => void; finished: (done: Progress) => void; scored: (done: JobProgress[]) => void }) {
    this.onChanged = on.changed;
    this.onFinished = on.finished;
    this.onScored = on.scored;
    this.stopped = false;
    this.asked = false;
    this.wake();
  }

  stop() {
    this.stopped = true;
    this.wakeUp?.();
    this.set(NOT_READING);
  }

  /** There may be new CVs to read, or people to score. */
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

  private take({ progress, hold, scoring }: NextAnswer, opened: boolean) {
    const last = this.state.progress;
    const isOver = progress.left === 0;
    const total = scoringTotal(scoring.jobs);
    const wasScoring = this.scored.size > 0;
    for (const one of scoring.jobs) this.scored.set(one.job, one);
    this.set({
      progress: isOver ? null : progress,
      hold: isOver || opened ? undefined : until(hold),
      scoring: scoring.jobs,
      scoreHold: total.left === 0 || opened ? undefined : until(scoring.hold),
      offline: null,
    });
    // Show the new details in the list behind it, but not after every single one.
    const isScored = wasScoring && total.left === 0;
    const finished = [progress.read, progress.failed, total.left, total.scored, total.failed].join();
    if ((isOver && last) || isScored || (finished !== this.seen && !opened && Date.now() - this.reloadedAt > RELOAD_MS)) {
      this.seen = finished;
      this.reloadedAt = Date.now();
      this.onChanged();
    }
    if (isOver && last) this.onFinished(last);
    if (isScored) {
      this.onScored([...this.scored.values()]);
      this.scored.clear();
    }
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
        const opened = !this.asked;
        const now = this.now && !opened;
        if (now) this.now = false;
        const result = await askAi<NextAnswer>("next", { now, opened });
        if (this.stopped) return;

        if (!result.answer || !result.progress || !result.scoring) {
          failures++;
          // Logged out, or invented data was switched on. Asking again won't help.
          const isOver = result.status === 401 || result.status === 409;
          if (this.state.progress || this.state.scoring.length > 0) this.set({ ...this.state, offline: result.error ?? null });
          else if (failures >= 3) return;
          if (isOver) return;
          await this.wait(Math.min(60, 4 * 2 ** (failures - 1)));
          continue;
        }

        failures = 0;
        this.asked = true;
        if (result.answer === "no-key") {
          // Someone removed it meanwhile.
          this.set(NOT_READING);
          this.onChanged();
          return;
        }
        this.take(result as NextAnswer, opened);

        const answers = [result.answer, result.scoring.answer];
        if (answers.includes("more")) continue;
        if (answers.includes("busy")) {
          await this.wait(4);
          continue;
        }
        // The list that goes on first decides. A long wait is cut in short ones, for a computer that slept.
        const waits = [result.hold?.seconds, result.scoring.hold?.seconds].filter((seconds) => seconds != null);
        if (waits.length > 0) await this.wait(Math.min(120, Math.max(2, Math.min(...waits) + 1)));
        // Nothing left, or only a person can help: a new key, or "Try again now".
        else if (!this.again) {
          this.now = false;
          // Something may be new next time, so first only ask how many there are.
          this.asked = false;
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
