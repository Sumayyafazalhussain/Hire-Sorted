import type { CandidateStatus } from "./fake-data";

export type ScoreLabel = "Strong" | "Good" | "Partial" | "Weak";

/**
 * The label for an AI score. The ranges are starting values from PLAN.md.
 * Someone missing a must-have can never be labelled higher than Partial.
 */
export function scoreLabel(score: number, missingMustHave = false): ScoreLabel {
  let label: ScoreLabel =
    score >= 80 ? "Strong" : score >= 60 ? "Good" : score >= 40 ? "Partial" : "Weak";
  if (missingMustHave && (label === "Strong" || label === "Good")) label = "Partial";
  return label;
}

export const statusLabels: Record<CandidateStatus, string> = {
  new: "New",
  shortlisted: "Shortlisted",
  pending: "Pending",
  hired: "Hired",
  rejected: "Rejected",
  saved: "Saved",
};

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "Today", "Yesterday" or a short date such as "24 Dec". */
export function formatDaysAgo(daysAgo: number, today: Date): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return shortDate.format(new Date(today.getTime() - daysAgo * 86_400_000));
}
