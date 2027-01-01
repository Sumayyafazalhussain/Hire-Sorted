import "server-only";

// What every AI company's file gives: the same two things, with the same
// inputs and outputs. HireSorted chooses the model, in that company's file.

export type Company = {
  /** The model for each kind of work. */
  models: Record<Work, string>;
  /** How many CVs are sent at the same time. */
  together: number;
  /** Asks about our models with this key. That's free. Throws an AiError when one can't be used. */
  checkKey(key: string): Promise<void>;
  /** Asks one question and gives back the filled-in form, which still has to be checked. Throws an AiError. */
  ask(key: string, work: Work, question: Question, most?: number): Promise<unknown>;
};

/**
 * "read" copies details out of a CV, so a small model is enough. "judge"
 * checks a CV against the requirements of a job, or drafts a job. A mistake
 * there puts a good person too low, so that's a stronger model.
 */
export type Work = "read" | "judge";

export type Question = {
  /** What to do. Written by us, never by a stranger. */
  instructions: string;
  /** The CV's words, or the file itself when it's a scan or a photo. Without a CV for a job draft. */
  cv: { text: string } | { type: "application/pdf" | "image/jpeg"; base64: string } | null;
  /** The last part, after the CV. */
  ask: string;
  /** The form that must be filled in, as a JSON Schema. */
  form: Record<string, unknown>;
};

/**
 * What can go wrong.
 *
 * With the key or the company, so every CV waits:
 *   key      the key is wrong or switched off
 *   access   the key works, but may not use our model
 *   credit   no credit left, or a spending limit was reached
 *   limit    too many requests. `seconds` is how long to wait, if they say so
 *   down     the company doesn't answer
 *
 * With this one CV, so it counts as a try:
 *   slow, answer (not the form we asked for), refused, file, long, empty
 */
export type AiProblem = "key" | "access" | "credit" | "limit" | "down" | "slow" | "answer" | "refused" | "file" | "long" | "empty";

/**
 * Only the kind of problem and the company's short code. The company's own
 * message is never kept, because it can repeat a part of the key or the CV.
 */
export class AiError extends Error {
  readonly problem: AiProblem;
  readonly status: number | undefined;
  readonly seconds: number | undefined;
  constructor(problem: AiProblem, status?: number, seconds?: number) {
    super(`The AI company said: ${problem}`);
    this.name = "AiError";
    this.problem = problem;
    this.status = status;
    this.seconds = seconds;
  }
}

/** After this long we stop waiting for an answer. Most take 5 to 20 seconds. */
export const READ_MS = 80_000;
export const CHECK_MS = 15_000;
/** Room for the longest CV. A usual answer is about 1,500 tokens. */
export const MOST_TOKENS = 16_000;

/** How long the company asks us to wait. Written in seconds, as a date, or in thousandths by OpenAI. */
function waitFrom(headers: Headers | undefined): number | undefined {
  const short = Number(headers?.get("retry-after-ms"));
  if (short > 0) return Math.ceil(short / 1000);
  const value = headers?.get("retry-after");
  if (!value) return undefined;
  const seconds = /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

/** What a company's own package throws. They look alike. */
type Thrown = { name?: string; status?: unknown; headers?: unknown; message?: unknown };

/**
 * Turns what a company's package threw into one of our problems. `own` looks
 * at that company's codes first.
 */
export function asAiError(thrown: unknown, own: (status: number | undefined, message: string) => AiProblem | undefined): AiError {
  if (thrown instanceof AiError) return thrown;
  const { name = "", status: code, headers, message } = (thrown ?? {}) as Thrown;
  const status = typeof code === "number" ? code : undefined;
  const wait = waitFrom(headers instanceof Headers ? headers : undefined);
  const words = typeof message === "string" ? message.slice(0, 2000) : "";
  const problem = own(status, words) ?? usual(status, name, words);
  return new AiError(problem, status, problem === "limit" || problem === "down" ? wait : undefined);
}

function usual(status: number | undefined, name: string, words: string): AiProblem {
  // No answer arrived. Too slow is about this CV, no connection is about the company.
  if (status === undefined) return /timeout|abort/i.test(name) || /timed? ?out|aborted/i.test(words) ? "slow" : "down";
  if (status === 401) return "key";
  if (status === 402) return "credit";
  if (status === 403 || status === 404) return "access";
  if (status === 408 || status === 504) return "slow";
  if (status === 413) return "long";
  if (status === 429) return "limit";
  // They don't accept this file, or what we sent with it.
  if (status === 400 || status === 422) return "file";
  return "down";
}

/** The answer as data. Anything that isn't JSON is a wrong answer. */
export function fromJson(text: unknown): unknown {
  if (typeof text !== "string" || !text || text.length > 200_000) throw new AiError("answer");
  try {
    return JSON.parse(text);
  } catch {
    throw new AiError("answer");
  }
}
