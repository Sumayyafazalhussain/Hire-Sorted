import type { Application, CandidateStatus, Job, Requirement, Result } from "./fake-data";

export type ScoreLabel = "Strong" | "Good" | "Partial" | "Weak";
export type ExperienceLabel = "Below" | "Exact" | "Above";

const weight = { must: 2, nice: 1 } as const;
const points: Record<Result, number> = { met: 1, partly: 0.5, missing: 0 };

/**
 * The app works out the score itself from what the AI found, so every
 * candidate is scored the same way: must-haves count double, a partly met
 * requirement counts half.
 */
export function scoreFor(app: Pick<Application, "results">, job: Job): number {
  let earned = 0;
  let total = 0;
  job.requirements.forEach((req, i) => {
    total += weight[req.kind];
    earned += weight[req.kind] * points[app.results[i] ?? "missing"];
  });
  return total ? Math.round((earned / total) * 100) : 0;
}

export function missesMustHave(app: Pick<Application, "results">, job: Job) {
  return job.requirements.some((req, i) => req.kind === "must" && app.results[i] === "missing");
}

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

const labelRank: Record<ScoreLabel, number> = { Strong: 0, Good: 1, Partial: 2, Weak: 3 };

export function experienceLabel(years: number, job: Job): ExperienceLabel {
  if (years < job.experience.min) return "Below";
  if (years > job.experience.max) return "Above";
  return "Exact";
}

export type Assessed = Application & {
  score: number;
  label: ScoreLabel;
  missingMustHave: boolean;
  experience: ExperienceLabel;
};

export function assess(app: Application, job: Job): Assessed {
  const score = scoreFor(app, job);
  const missingMustHave = missesMustHave(app, job);
  return {
    ...app,
    score,
    missingMustHave,
    label: scoreLabel(score, missingMustHave),
    experience: experienceLabel(app.years, job),
  };
}

/** Scores every application against its job. */
export function assessAll(apps: Application[], jobs: Job[]): Assessed[] {
  const byId = new Map(jobs.map((job) => [job.id, job]));
  return apps.flatMap((app) => {
    const job = byId.get(app.jobId);
    return job ? [assess(app, job)] : [];
  });
}

/** Best match first: by label, then by score. */
export function byBestMatch(a: Assessed, b: Assessed) {
  return labelRank[a.label] - labelRank[b.label] || b.score - a.score || a.name.localeCompare(b.name);
}

export const statusLabels: Record<CandidateStatus, string> = {
  new: "New",
  shortlisted: "Shortlisted",
  pending: "Pending",
  hired: "Hired",
  rejected: "Rejected",
  saved: "Saved",
};

export const statusHelp: Record<CandidateStatus, string> = {
  new: "Not reviewed yet",
  shortlisted: "Selected for interview",
  pending: "Reviewed, not decided",
  hired: "Hired",
  rejected: "Not going ahead",
  saved: "Good for a future role",
};

export function yearsText(years: number) {
  if (years === 0) return "No relevant experience";
  return `${years} ${years === 1 ? "year" : "years"}`;
}

/** The years a job asks for, such as "1 year", "3 years" or "2 to 4 years". */
export function yearsRange(min: number, max: number) {
  if (min === max) return `${min} ${min === 1 ? "year" : "years"}`;
  return `${min} to ${max} years`;
}

export function experienceText(years: number, job: Job) {
  return `${yearsText(years)}. The job asks for ${yearsRange(job.experience.min, job.experience.max)}.`;
}

/** Splits "[[highlighted]] rest" into its parts. */
export function splitEvidence(line: string) {
  const match = line.match(/^(.*?)\[\[(.+?)\]\](.*)$/);
  if (!match) return { before: line, mark: "", after: "" };
  return { before: match[1], mark: match[2], after: match[3] };
}

/** A stable small number from a string, to pick evidence lines. */
function seedOf(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function evidenceFor(app: Pick<Application, "id">, req: Requirement, result: Result) {
  const lines = result === "met" ? req.met : result === "partly" ? req.partly : [];
  if (!lines.length) return null;
  return splitEvidence(lines[seedOf(app.id + req.id) % lines.length]);
}

/** A made-up result for one requirement, the same every time for a seed. */
export function resultFromSeed(seed: string, req: Pick<Requirement, "id" | "kind">): Result {
  const roll = ((seedOf(seed + req.id) * 1103515245 + 12345) >>> 0) % 10;
  if (req.kind === "must") return roll < 6 ? "met" : roll < 9 ? "partly" : "missing";
  return roll < 4 ? "met" : roll < 7 ? "partly" : "missing";
}

/** Results for a CV the AI reads when it is imported into a job. */
export function resultsFromSeed(seed: string, job: Job): Result[] {
  return job.requirements.map((req) => resultFromSeed(seed + job.id, req));
}

/** Evidence lines for a requirement HR adds, until real CVs are read. */
export function genericEvidence(label: string) {
  return {
    met: [`[[${label}]] in the current role, used every day.`, `[[Two years of ${label}]] at a previous company.`],
    partly: [`[[Some ${label}]] in a short course.`],
  };
}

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

/** The same, for use inside a sentence: "today", "yesterday", "24 Dec". */
export function formatDaysAgoInSentence(daysAgo: number, today: Date): string {
  const text = formatDaysAgo(daysAgo, today);
  return daysAgo <= 1 ? text.toLowerCase() : text;
}
