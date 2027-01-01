import type { ReadingProblem } from "./ai/readings";
import type { AiProviderId } from "./ai-providers";
import { countExperience, jobText, type Job as WorkedJob } from "./cv/experience";
import type { Application, CandidateStatus, Job, Requirement, Result } from "./fake-data";
import { checkOf } from "./requirements";

export type ScoreLabel = "Strong" | "Good" | "Partial" | "Weak";
export type ExperienceLabel = "Below" | "Exact" | "Above";

const weight = { must: 2, nice: 1 } as const;
// "check" has no proof in the CV, so it earns nothing until HR has looked.
const points: Record<Result, number> = { met: 1, partly: 0.5, missing: 0, check: 0 };

/** One result for each requirement of the job, in the same order. Null when it isn't checked. */
type Results = (Result | null)[];

/** What a CV can prove. Spoken English can't be, and someone's age may not be asked. Those never change a score. */
const counts = (req: Pick<Requirement, "label">) => checkOf(req.label) === "cv";

/**
 * The app works out the score itself from what the AI found, so every
 * candidate is scored the same way: must-haves count double, a partly met
 * requirement counts half.
 */
export function scoreFor(results: Results, job: Job): number {
  let earned = 0;
  let total = 0;
  job.requirements.forEach((req, i) => {
    if (!counts(req)) return;
    total += weight[req.kind];
    earned += weight[req.kind] * points[results[i] ?? "missing"];
  });
  return total ? Math.round((earned / total) * 100) : 0;
}

/** A must-have is missing, or its proof isn't in the CV. */
export function missesMustHave(results: Results, job: Job) {
  return job.requirements.some((req, i) => req.kind === "must" && counts(req) && (results[i] === "missing" || results[i] === "check"));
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

/** How well someone fits a job. */
export type Match = {
  score: number;
  label: ScoreLabel;
  /** A must-have is missing or has to be checked, so the label stays at Partial. */
  missingMustHave: boolean;
  /** How many requirements HR has to look at, because their proof isn't in the CV. */
  toCheck: number;
};

export function matchFor(results: Results, job: Job): Match {
  const score = scoreFor(results, job);
  const missingMustHave = missesMustHave(results, job);
  return {
    score,
    missingMustHave,
    label: scoreLabel(score, missingMustHave),
    toCheck: job.requirements.filter((req, i) => counts(req) && results[i] === "check").length,
  };
}

/** An invented person in a job, with their score. */
export type Assessed = Application & Match & { experience: ExperienceLabel };

export function assess(app: Application, job: Job): Assessed {
  return { ...app, ...matchFor(app.results, job), experience: experienceLabel(app.years, job) };
}

/** Scores every application against its job. */
export function assessAll(apps: Application[], jobs: Job[]): Assessed[] {
  const byId = new Map(jobs.map((job) => [job.id, job]));
  return apps.flatMap((app) => {
    const job = byId.get(app.jobId);
    return job ? [assess(app, job)] : [];
  });
}

type Ranked = { name: string; match: Match | null };

/** Best match first: by label, then by score. People without a score come last. */
export function byBestMatch(a: Ranked, b: Ranked) {
  if (!a.match || !b.match) return Number(!a.match) - Number(!b.match) || a.name.localeCompare(b.name);
  return labelRank[a.match.label] - labelRank[b.match.label] || b.match.score - a.match.score || a.name.localeCompare(b.name);
}

// ---------------------------------------------------------------------------
// One person in one job, as AI screening, Candidates and the Dashboard show it
// ---------------------------------------------------------------------------

/**
 *   done      every requirement was checked
 *   nothing   the job has no requirement that a CV can prove
 *   waiting   in the list for the AI
 *   paused    waits until HR asks: the job is closed, or a requirement changed
 *   failed    stopped after three tries
 *   unread    their CV wasn't read yet, so there's nothing to check
 */
export type ScoreState = "done" | "nothing" | "waiting" | "paused" | "failed" | "unread";

/** What the AI found for one person in one job. */
export type Scored = {
  state: ScoreState;
  /** Why it stopped. */
  problem: ReadingProblem | null;
  results: Results;
  /** Null until every requirement was checked with the same CV. */
  match: Match | null;
  /** Null when the relevant work isn't known, or its dates aren't clear. */
  experience: ExperienceLabel | null;
  /** Relevant work in months, counted by us. */
  months: number | null;
  /** Read from a picture, so the lines couldn't be compared with its text. */
  fromScan: boolean;
  /** The results are from an older CV. The newer one waits to be checked. */
  olderCv: boolean;
  /** They were checked before, so this would be again. */
  checkedBefore: boolean;
  provider: AiProviderId | null;
  /** When it was last finished. Other proof, another time. */
  checkedAt: string | null;
};

export type InJob = Scored & {
  /** The application: one person in one job. */
  id: string;
  /** Null for invented people. */
  personId: string | null;
  jobId: string;
  name: string;
  email: string | null;
  currentRole: string | null;
  city: string | null;
  status: CandidateStatus;
  importedDaysAgo: number;
  savedEarlier: boolean;
  scanned: boolean;
  cvCount: number;
};

/** Invented people always have a score. */
export function inventedInJob(app: Application, job: Job): InJob {
  return {
    id: app.id,
    personId: null,
    jobId: app.jobId,
    name: app.name,
    email: app.email,
    currentRole: app.currentRole,
    city: app.city,
    status: app.status,
    importedDaysAgo: app.importedDaysAgo,
    savedEarlier: Boolean(app.savedEarlier),
    scanned: Boolean(app.scanned),
    cvCount: app.cvCount,
    state: "done",
    problem: null,
    results: app.results,
    match: matchFor(app.results, job),
    experience: experienceLabel(app.years, job),
    months: app.years * 12,
    fromScan: false,
    olderCv: false,
    checkedBefore: true,
    provider: null,
    checkedAt: null,
  };
}

/** Everyone in a job that still exists. */
export function inventedInJobs(apps: Application[], jobs: Job[]): InJob[] {
  const byId = new Map(jobs.map((job) => [job.id, job]));
  return apps.flatMap((app) => {
    const job = byId.get(app.jobId);
    return job ? [inventedInJob(app, job)] : [];
  });
}

/** What the database holds about scoring one person for one job. */
export type ScoringRow = {
  status: "waiting" | "paused" | "working" | "done" | "failed";
  problem: ReadingProblem | null;
  reading_id: string | null;
  provider: AiProviderId | null;
  from_scan: boolean;
  relevant_work: WorkedJob[];
  compared_title: string | null;
  finished_at: string | null;
};

const sameWords = (a: string | null, b: string) => a !== null && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Works out how a real person fits a job, from what the AI found. All results
 * come from one CV, and there's only a score when every requirement was
 * checked. So a score never mixes old and new results.
 */
export function scoredFrom(
  row: { scoring: ScoringRow | null; results: { requirement_id: string; result: Result }[] },
  job: Job,
  /** Their newest CV that was read, and the jobs in it. */
  cv: { reading: string | null; work: WorkedJob[] },
  today: Date,
): Scored {
  const { scoring } = row;
  const byRequirement = new Map(row.results.map((r) => [r.requirement_id, r.result]));
  const hasResults = Boolean(scoring?.reading_id);
  const results = job.requirements.map((req) => (counts(req) && hasResults ? (byRequirement.get(req.id) ?? null) : null));
  const countable = job.requirements.some(counts);
  const complete = hasResults && job.requirements.every((req, i) => !counts(req) || results[i] !== null);
  // Which of their jobs are relevant depends on the job's title.
  const compared = hasResults && (sameWords(scoring!.compared_title, job.title) || cv.work.length === 0);
  const months = compared ? countExperience(scoring!.relevant_work, today).months : null;

  const isNew = scoring?.reading_id !== cv.reading;
  const isFinished = complete && compared && !isNew;
  // Between a change and the next look at the list, the saved state is behind.
  const state: ScoreState = !cv.reading
    ? "unread"
    : isFinished
      ? countable
        ? "done"
        : "nothing"
      : scoring && scoring.status !== "done"
        ? scoring.status === "working"
          ? "waiting"
          : scoring.status
        : isNew && job.status === "open"
          ? "waiting"
          : "paused";

  return {
    state,
    problem: state === "failed" ? (scoring?.problem ?? "ours") : null,
    results,
    match: complete && countable ? matchFor(results, job) : null,
    experience: months === null ? null : experienceLabel(Math.floor(months / 12), job),
    months,
    fromScan: hasResults && scoring!.from_scan,
    olderCv: hasResults && isNew,
    checkedBefore: hasResults,
    provider: hasResults ? scoring!.provider : null,
    checkedAt: hasResults ? scoring!.finished_at : null,
  };
}

/** Under someone's name: their job now, or the last one. */
export function roleText(currentJob: string | null, work: WorkedJob[]): string | null {
  return currentJob ?? (work[0] ? `Last job: ${jobText(work[0])}` : null);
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

const SMALL_WORDS = new Set(["and", "or", "with", "of", "in", "the", "for", "a", "an", "to", "at", "on", "use", "using", "experience", "knowledge", "skills", "good", "basic"]);

/** The line from the CV in parts, with the words of the requirement marked. */
export function markWords(line: string, label: string): { text: string; marked: boolean }[] {
  const words = (label.toLowerCase().match(/[\p{L}\d][\p{L}\d.+#]*/gu) ?? []).map((w) => w.replace(/\.$/, "")).filter((w) => w.length > 1 && !SMALL_WORDS.has(w));
  if (words.length === 0) return [{ text: line, marked: false }];
  const any = words.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.+#]/g, "\\$&")).join("|");
  return line
    .split(new RegExp(`(?<![\\p{L}\\d])((?:${any})(?![\\p{L}\\d]))`, "iu"))
    .map((text, i) => ({ text, marked: i % 2 === 1 }))
    .filter(({ text }) => text);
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

export function evidenceFor(app: Pick<Application, "id">, req: Requirement, result: Result | null) {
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
