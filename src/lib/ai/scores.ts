// The words for scoring people with AI, used in the browser and on the server:
// how far it is, why it's waiting, and about what it costs.

import { providerById, type AiProviderId } from "@/lib/ai-providers";
import type { Hold, HoldReason, ReadingAnswer, ReadingProblem } from "./readings";

/** "Scoring 4 of 20" for one job. Only jobs with people in the list are in it. */
export type JobProgress = {
  job: string;
  left: number;
  /** Finished since the oldest of those joined the list. */
  scored: number;
  /** Stopped after three tries, in the same time. */
  failed: number;
};

export type ScoringAnswer = {
  answer: "more" | "busy" | "idle" | "held" | "no-key";
  hold?: Hold;
  jobs: JobProgress[];
};

/** What /api/ai/next gives back: first the CVs to read, then the people to score. */
export type NextAnswer = ReadingAnswer & { scoring: ScoringAnswer };

export const scoringTotal = (jobs: JobProgress[]) =>
  jobs.reduce((sum, { left, scored, failed }) => ({ left: sum.left + left, scored: sum.scored + scored, failed: sum.failed + failed }), { left: 0, scored: 0, failed: 0 });

/** One clear message for everything that waits. Admins read what to do about it. */
export function scoreHoldText(reason: HoldReason, provider: AiProviderId, isAdmin: boolean): string {
  const { short, company } = providerById(provider);
  const ask = (todo: string) => (isAdmin ? todo : `Ask an admin to do this: ${todo.charAt(0).toLowerCase()}${todo.slice(1)}`);
  switch (reason) {
    case "key":
      return `${company} didn’t accept the key. ${ask("Check it in Settings, or save a new one.")}`;
    case "access":
      return `This key can’t use ${short}’s model for scoring. ${ask(`Check what the key may use in your ${company} account, or save another key in Settings.`)}`;
    case "credit":
      return `There’s no credit left at ${company}, or a spending limit was reached. ${ask(`Add credit in your ${company} account.`)}`;
    case "limit":
      return `${company}’s limit is reached for now. Everyone who’s already scored stays, and scoring goes on by itself while HireSorted is open.`;
    case "down":
      return `${company} isn’t answering right now. HireSorted tries again by itself.`;
    case "scanner":
      return "The virus scanner isn’t answering, so no files are opened. HireSorted tries again by itself.";
    case "ours":
      return "Something went wrong on our side. HireSorted tries again by itself.";
  }
}

export const scoreProblemText: Record<ReadingProblem, string> = {
  slow: "The AI took too long three times.",
  answer: "The AI didn’t give a usable answer three times.",
  refused: "The AI refused to check this CV three times.",
  file: "The AI couldn’t open this file.",
  long: "This file is too long to check.",
  empty: "No readable CV was found in this file.",
  down: "The AI company didn’t answer many times in a row.",
  ours: "Something went wrong on our side three times.",
};

/** Why a job draft didn't work. */
export function draftProblemText(problem: HoldReason | ReadingProblem, provider: AiProviderId): string {
  const { company } = providerById(provider);
  switch (problem) {
    case "key":
    case "access":
    case "credit":
      return scoreHoldText(problem, provider, true).replace("for scoring", "for this");
    case "limit":
      return `${company}’s limit is reached for now. Try again in a few minutes.`;
    case "slow":
    case "down":
      return `${company} isn’t answering right now. Try again in a minute.`;
    case "refused":
      return "The AI didn’t want to write this. Change the words and try again.";
    case "ours":
      return "Something went wrong on our side. Try again.";
    default:
      return "The AI’s draft wasn’t usable. Try again.";
  }
}

/** Dollars for a million tokens, read and written. Checked on 1 January 2027, in the files of the companies. */
const PRICES: Record<AiProviderId, { read: number; written: number }> = {
  anthropic: { read: 2, written: 10 },
  openai: { read: 1, written: 5 },
  google: { read: 1.5, written: 7.5 },
};

/** About what it costs to check this many people, in dollars. For CVs of two pages. */
export function scoringCost(provider: AiProviderId, people: number, requirements: number): number {
  const { read, written } = PRICES[provider];
  return (people * ((1900 + 40 * requirements) * read + (1100 + 60 * requirements) * written)) / 1_000_000;
}

/** "about $0.24", or "less than 1 cent". */
export function costText(dollars: number): string {
  return dollars < 0.01 ? "less than 1 cent" : `about $${dollars.toFixed(2)}`;
}

/** "at 13:05", "tomorrow at 13:05" */
export function whenText(at: Date, now: Date): string {
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  return days <= 0 ? `at ${time}` : days === 1 ? `tomorrow at ${time}` : `on ${at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} at ${time}`;
}
