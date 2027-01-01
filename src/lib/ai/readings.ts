// The words for reading CVs with AI, used in the browser and on the server:
// how far it is, why it's waiting, and what the page gets back.

import { providerById, type AiProviderId } from "@/lib/ai-providers";

/** Why every CV waits. */
export type HoldReason = "key" | "access" | "credit" | "limit" | "down" | "scanner" | "ours";

export type Hold = {
  reason: HoldReason;
  /** Until it's tried again by itself. Null when someone has to do something first. */
  seconds: number | null;
};

export type Progress = {
  /** CVs that still have to be read. */
  left: number;
  /** Read since the oldest of those joined the list. */
  read: number;
  /** Stopped after three tries, in the same time. */
  failed: number;
};

/** What /api/ai/next gives back. The page asks again until it's "idle". */
export type ReadingAnswer = {
  answer: "more" | "busy" | "idle" | "held" | "no-key";
  hold?: Hold;
  progress: Progress;
};

/** One clear message for everything that waits. Admins read what to do about it. */
export function holdText(reason: HoldReason, provider: AiProviderId, isAdmin: boolean): string {
  const { short, company } = providerById(provider);
  const ask = (todo: string) => (isAdmin ? todo : `Ask an admin to do this: ${todo.charAt(0).toLowerCase()}${todo.slice(1)}`);
  switch (reason) {
    case "key":
      return `${company} didn’t accept the key. ${ask("Check it in Settings, or save a new one.")}`;
    case "access":
      return `This key can’t use ${short}’s model for reading CVs. ${ask(`Check what the key may use in your ${company} account, or save another key in Settings.`)}`;
    case "credit":
      return `There’s no credit left at ${company}, or a spending limit was reached. ${ask(`Add credit in your ${company} account.`)}`;
    case "limit":
      return `${company} only reads a certain number of CVs at a time. Reading goes on by itself.`;
    case "down":
      return `${company} isn’t answering right now. HireSorted tries again by itself.`;
    case "scanner":
      return "The virus scanner isn’t answering, so no files are opened. HireSorted tries again by itself.";
    case "ours":
      return "Something went wrong on our side. HireSorted tries again by itself.";
  }
}

/** Why one CV wasn't read, as it's saved with that CV. */
export type ReadingProblem = "slow" | "answer" | "refused" | "file" | "long" | "empty" | "down" | "ours";

export const problemText: Record<ReadingProblem, string> = {
  slow: "The AI took too long three times.",
  answer: "The AI didn’t give a usable answer three times.",
  refused: "The AI refused to read this CV three times.",
  file: "The AI couldn’t open this file.",
  long: "This file is too long to read.",
  empty: "No readable CV was found in this file.",
  down: "The AI company didn’t answer many times in a row.",
  ours: "Something went wrong on our side three times.",
};

/** The answer to testing a key. `problem` is one of the hold reasons, or that it took too long. */
export function keyProblemText(reason: HoldReason | "slow", provider: AiProviderId): string {
  const { short, company } = providerById(provider);
  switch (reason) {
    case "key":
      return `${company} didn’t accept this key. Check that it’s complete and hasn’t been deleted.`;
    case "access":
      return `The key works, but it can’t use all the ${short} models that HireSorted needs. Check what it may use in your ${company} account.`;
    case "credit":
      return `There’s no credit at ${company}, or a spending limit was reached. Add credit there, then try again.`;
    case "limit":
      return `${company} gets too many requests with this key right now. Wait a minute, then try again.`;
    case "down":
    case "slow":
      return `${company} isn’t answering right now. Try again in a few minutes.`;
    default:
      return "Something went wrong on our side. Try again.";
  }
}
