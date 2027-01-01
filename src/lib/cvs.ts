import "server-only";

import { io } from "next/cache";
import { cache } from "react";
import type { AiProviderId } from "@/lib/ai-providers";
import type { ReadingProblem } from "@/lib/ai/readings";
import { roleText, scoredFrom, type InJob, type Scored, type ScoringRow } from "@/lib/candidates";
import { countExperience, type Experience, type Job } from "@/lib/cv/experience";
import type { CandidateStatus, EducationLevel, FileType, Result } from "@/lib/fake-data";
import { getJobs } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";

// The real people, their CVs and how they fit their jobs. Everything is read
// with the signed-in person's own pass, so the database rules decide what
// comes back. Nothing here asks the AI. Call requireWorkspace() first.

/** The database gives at most this many lines at once. */
const PAGE = 1000;
/** The most people All CVs shows at once. */
const MOST_PEOPLE = 2000;
const MOST_APPLICATIONS = 5000;

export type CvFile = {
  id: string;
  name: string;
  type: FileType;
  size: number;
  source: "email" | "upload";
  /** A scan or a photo: only the AI can read it. */
  scanned: boolean;
  /** "pending" means not scanned for viruses yet. */
  scanStatus: "pending" | "clean" | "infected";
  addedAt: string;
};

/** Why two people may be the same: one address with two names, one name and phone with two addresses, or the same file. */
export type DuplicateReason = "email" | "phone" | "file";

/** What the AI read from someone's CV. */
export type ReadCv = {
  /** The job they have now, such as "Accountant at Gulberg Traders". */
  currentJob: string | null;
  city: string | null;
  /** Counted by us, from the dates of the jobs. */
  experience: Experience;
  /** Newest first. */
  education: string[];
  level: EducationLevel | null;
  skills: string[];
  /** Newest first. */
  jobs: Job[];
  /** Which AI read it. */
  provider: AiProviderId;
  /** Read from a picture, so the name, email and phone couldn't be compared with its text. */
  fromScan: boolean;
  /** What the AI said about these isn't in the CV, so the old ones were kept. */
  toCheck: ("name" | "email" | "phone")[];
  notes: ("hidden-text" | "for-ai" | "long")[];
};

export type RealPerson = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  /** Where the name and address came from. Only "cv" was read from the CV itself. */
  detailsFrom: "cv" | "email" | "file";
  scanned: boolean;
  /** Null until the AI has read a CV of theirs. */
  read: ReadCv | null;
  /** A CV of theirs is in the list to be read. */
  waiting: boolean;
  /** Why their newest CV couldn't be read, after three tries. */
  failed: ReadingProblem | null;
  /** When their last CV came in. */
  addedAt: string;
  /** Newest first. */
  files: CvFile[];
  applications: { id: string; jobId: string; status: CandidateStatus; scored: Scored }[];
  duplicates: { id: string; name: string; email: string | null; reason: DuplicateReason }[];
};

export type PeopleStart = {
  people: RealPerson[];
  /** Older people who don't fit on the screen. */
  hidden: number;
  /** When the server read this. */
  loadedAt: string;
};

/** What the AI found for someone in a job, without the lines from the CV. */
const SCORED =
  "scoring:scorings (status, problem, reading_id, provider, from_scan, relevant_work, compared_title, finished_at), results:requirement_results (requirement_id, result)";
type ScoredRow = { scoring: ScoringRow | null; results: { requirement_id: string; result: Result }[] };

type PersonRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  details_from: RealPerson["detailsFrom"];
  scanned: boolean;
  created_at: string;
  current_job: string | null;
  city: string | null;
  education: string | null;
  education_level: EducationLevel | null;
  skills: string[];
  work_history: Job[];
  readings: {
    id: string;
    status: "waiting" | "working" | "done" | "failed" | "skipped";
    problem: ReadingProblem | null;
    provider: AiProviderId | null;
    from_scan: boolean;
    shown: boolean;
    notes: ReadCv["notes"];
    to_check: ReadCv["toCheck"];
    queued_at: string;
  }[];
  files: {
    id: string;
    file_name: string;
    file_type: FileType;
    size_bytes: number;
    source: CvFile["source"];
    scanned: boolean;
    scan_status: CvFile["scanStatus"];
    created_at: string;
  }[];
  applications: ({ id: string; job_id: string; status: CandidateStatus; imported_at: string } & ScoredRow)[];
};
type DuplicateRow = { candidate_id: string; other_id: string; reason: DuplicateReason };

const NOT_LOADED = "Couldn't load your CVs. Refresh the page to try again.";

/** What the AI read, when it has read a CV of theirs. */
function readCv(row: PersonRow, today: Date): ReadCv | null {
  const shown = row.readings.find((r) => r.shown);
  if (!shown?.provider) return null;
  return {
    currentJob: row.current_job,
    city: row.city,
    // Counted again each time, because a current job goes on.
    experience: countExperience(row.work_history, today),
    education: row.education?.split("\n") ?? [],
    level: row.education_level,
    skills: row.skills,
    jobs: row.work_history,
    provider: shown.provider,
    fromScan: shown.from_scan,
    toCheck: shown.to_check,
    notes: shown.notes,
  };
}

/** Everyone in All CVs, with their files, jobs and possible duplicates. The last ones to send a CV come first. */
export const getPeople = cache(async (workspaceId: string): Promise<PeopleStart> => {
  await io();
  const loadedAt = new Date().toISOString();
  const supabase = await createClient();

  async function loadPeople() {
    const rows: PersonRow[] = [];
    let total = 0;
    for (let from = 0; from < MOST_PEOPLE; from += PAGE) {
      const { data, error, count } = await supabase
        .from("candidates")
        .select(
          "id, full_name, email, phone, details_from, scanned, created_at, current_job, city, education, education_level, skills, work_history, files:cv_files (id, file_name, file_type, size_bytes, source, scanned, scan_status, created_at), readings:cv_readings (id, status, problem, provider, from_scan, shown, notes, to_check, queued_at), applications (id, job_id, status, imported_at, " +
            SCORED +
            ")",
          { count: "exact" },
        )
        .eq("workspace_id", workspaceId)
        .order("last_active_at", { ascending: false })
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(NOT_LOADED);
      rows.push(...(data as unknown as PersonRow[]));
      total = count ?? rows.length;
      if (rows.length >= total || data.length === 0) break;
    }
    return { rows, total };
  }

  async function loadDuplicates() {
    const { data, error } = await supabase
      .from("possible_duplicates")
      .select("candidate_id, other_id, reason")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    if (error) throw new Error(NOT_LOADED);
    return data as DuplicateRow[];
  }

  const [{ rows, total }, pairs, jobs] = await Promise.all([loadPeople(), loadDuplicates(), getJobs(workspaceId)]);
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const duplicates = new Map<string, RealPerson["duplicates"]>();
  for (const { candidate_id, other_id, reason } of pairs) {
    for (const [id, otherId] of [
      [candidate_id, other_id],
      [other_id, candidate_id],
    ]) {
      const other = byId.get(otherId);
      if (!other) continue;
      duplicates.set(id, [...(duplicates.get(id) ?? []), { id: other.id, name: other.full_name, email: other.email, reason }]);
    }
  }

  const today = new Date(loadedAt);
  const people = rows.map((row): RealPerson => {
    const waiting = row.readings.some((r) => r.status === "waiting" || r.status === "working");
    const failed = row.readings.filter((r) => r.status === "failed").sort((a, b) => b.queued_at.localeCompare(a.queued_at))[0];
    const files = [...row.files].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.file_name.localeCompare(b.file_name));
    return {
      id: row.id,
      name: row.full_name,
      email: row.email,
      phone: row.phone,
      detailsFrom: row.details_from,
      scanned: row.scanned,
      read: readCv(row, today),
      waiting,
      failed: failed ? (failed.problem ?? "ours") : null,
      addedAt: files[0]?.created_at ?? row.created_at,
      files: files.map((f) => ({
        id: f.id,
        name: f.file_name,
        type: f.file_type,
        size: f.size_bytes,
        source: f.source,
        scanned: f.scanned,
        scanStatus: f.scan_status,
        addedAt: f.created_at,
      })),
      applications: [...row.applications]
        .sort((a, b) => b.imported_at.localeCompare(a.imported_at))
        .flatMap((a) => {
          const job = jobById.get(a.job_id);
          const cv = { reading: row.readings.find((r) => r.shown)?.id ?? null, work: row.work_history };
          return job ? [{ id: a.id, jobId: a.job_id, status: a.status, scored: scoredFrom(a, job, cv, today) }] : [];
        }),
      duplicates: duplicates.get(row.id) ?? [],
    };
  });
  return { people, hidden: Math.max(0, total - people.length), loadedAt };
});

/** A real person in a job. The page works out the days from `addedAt`, by the clock of the person looking. */
export type RealInJob = Omit<InJob, "importedDaysAgo"> & { addedAt: string };
export type ApplicationsStart = { applications: RealInJob[]; loadedAt: string };

type InJobRow = {
  id: string;
  job_id: string;
  status: CandidateStatus;
  imported_at: string;
  person: {
    id: string;
    full_name: string;
    email: string | null;
    city: string | null;
    current_job: string | null;
    scanned: boolean;
    work_history: Job[];
    readings: { id: string }[];
    files: { id: string }[];
  };
} & ScoredRow;

/** Everyone in a job with how they fit it, the newest first. Only open jobs, unless `closed` is set. */
export const getApplications = cache(async (workspaceId: string, closed: boolean): Promise<ApplicationsStart> => {
  await io();
  const loadedAt = new Date().toISOString();
  const today = new Date(loadedAt);
  const supabase = await createClient();
  const jobById = new Map((await getJobs(workspaceId)).map((job) => [job.id, job]));
  const applications: RealInJob[] = [];
  for (let from = 0; from < MOST_APPLICATIONS; from += PAGE) {
    const { data, error } = await supabase
      .from("applications")
      .select(
        "id, job_id, status, imported_at, job:jobs!inner (status), person:candidates!inner (id, full_name, email, city, current_job, scanned, work_history, readings:cv_readings (id), files:cv_files (id)), " +
          SCORED,
      )
      .eq("workspace_id", workspaceId)
      .in("job.status", closed ? ["open", "closed"] : ["open"])
      .eq("person.readings.shown", true)
      .order("imported_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error("Couldn't load your candidates. Refresh the page to try again.");
    const rows = data as unknown as InJobRow[];
    for (const row of rows) {
      const job = jobById.get(row.job_id);
      if (!job) continue;
      const { person } = row;
      applications.push({
        id: row.id,
        personId: person.id,
        jobId: row.job_id,
        name: person.full_name,
        email: person.email,
        currentRole: roleText(person.current_job, person.work_history),
        city: person.city,
        status: row.status,
        addedAt: row.imported_at,
        savedEarlier: false,
        scanned: person.scanned,
        cvCount: person.files.length,
        ...scoredFrom(row, job, { reading: person.readings[0]?.id ?? null, work: person.work_history }, today),
      });
    }
    if (rows.length < PAGE) break;
  }
  return { applications, loadedAt };
});
