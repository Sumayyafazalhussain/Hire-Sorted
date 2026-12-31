import type { ImportOutcome, ProblemFile } from "./outcomes";

// How an import is going, as the server tells it to the browser.

/** Why an import is waiting. */
export type HoldReason = "scanner" | "mail" | "password" | "ours";

export type ImportProgress = {
  id: string;
  source: "inbox" | "upload";
  jobId: string | null;
  state: "running" | "done" | "cancelled";
  /** Cancel was pressed. Set while the last group is still finishing too. */
  cancelled: boolean;
  heldFor: HoldReason | null;
  total: number;
  /** Uploaded files that haven't arrived yet. */
  uploading: number;
  finished: number;
  /** Left out by Cancel. */
  stopped: number;
  newPeople: number;
  counts: Partial<Record<ImportOutcome, number>>;
  /** People who were already here and got another CV. */
  joined: string[];
  problems: ProblemFile[];
};

export type NextAnswer = {
  /**
   * "more": a group was done, ask again. "busy": another tab or person is
   * working on it. "held": it waits for a while. "idle": nothing to do.
   */
  answer: "more" | "busy" | "held" | "idle";
  reason?: HoldReason;
  /** For "held": how long it still waits. */
  seconds?: number;
  imports: ImportProgress[];
  /** Uploads that weren't finished within a day, and are gone now. */
  removed?: number;
};

export const HOLD_TEXT: Record<HoldReason, string> = {
  scanner: "The virus scanner isn’t answering, so the CVs are waiting. HireSorted tries again by itself.",
  mail: "Your mail server isn’t answering, so the emails are waiting. HireSorted tries again by itself.",
  password: "Your mail server didn’t accept the app password, so the emails are waiting. Update it in Settings.",
  ours: "Something went wrong on our side, so the CVs are waiting. HireSorted tries again by itself.",
};

/** One link for one file. It can't be used for anything else, and stops working after 2 hours. */
export type UploadLink = { item: string; path: string; token: string };
