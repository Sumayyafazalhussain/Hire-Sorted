import "server-only";

import type { AiProviderId } from "@/lib/ai-providers";
import { StoreError, type StoredFile } from "@/lib/cv/cv-store";
import type { Job } from "@/lib/cv/experience";
import { checkOf } from "@/lib/requirements";
import { openForMyWorkspace } from "@/lib/supabase/secret";
import type { AiKey } from "./reading-store";
import type { HoldReason, ReadingProblem } from "./readings";
import type { JobProgress } from "./scores";

// What the server's secret key is used for with scoring: the list of people to
// check, and saving what the AI found. Everything here only works on the
// workspace of the person who is signed in (see supabase/secret.ts).

export type ClaimedScoring = {
  /** The application: one person in one job. */
  id: string;
  /** The CV that's checked. */
  reading: string;
  file: StoredFile;
  person: { full_name: string; email: string | null; phone: string | null };
  /** The jobs that were read from this CV. */
  work: Job[];
  title: string;
  requirements: { id: string; label: string }[];
  /** Requirements that were checked with this CV before. */
  have: string[];
  /** Their jobs were compared with this title before. */
  compared: boolean;
};
export type ScoreClaim =
  | { answer: "work"; ticket: string; items: ClaimedScoring[] }
  | { answer: "busy" | "idle" | "no-key" }
  | { answer: "held"; reason: HoldReason; seconds: number | null };

export type Found = { requirement: string; label: string; result: "met" | "partly" | "missing" | "check"; evidence: string | null };
export type Scoring = {
  reading: string;
  title: string;
  /** Every requirement the job had, also the ones that aren't for the AI. Later ones are checked next. */
  seen: string[];
  results: Found[];
  /** Null when the AI wasn't asked about their jobs. */
  relevant_work: Job[] | null;
  from_scan: boolean;
  /** Null when no AI was needed. */
  provider: AiProviderId | null;
  model: string | null;
};

/** Their own message could repeat what was sent, so only the code is written down. */
function refused(what: string, code: unknown): never {
  console.error(`AI: ${what} was refused (${typeof code === "string" || typeof code === "number" ? code : "no code"}).`);
  throw new StoreError();
}

export type ScoreStore = NonNullable<Awaited<ReturnType<typeof openScoreStore>>>;

/** Null when nobody is signed in, or they have no workspace. */
export async function openScoreStore() {
  const mine = await openForMyWorkspace();
  if (!mine) return null;
  const { supabase, workspaceId } = mine;

  async function call<T>(name: string, values: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.rpc(name, { p_workspace: workspaceId, ...values });
    if (error) refused(name, error.code);
    return data as T;
  }

  /** The requirements the AI may check, in all jobs. */
  async function forTheAi(): Promise<string[]> {
    const ids: string[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("job_requirements")
        .select("id, label")
        .eq("workspace_id", workspaceId)
        .order("id")
        .range(from, from + 999);
      if (error) refused("finding the requirements", error.code);
      const rows = data as { id: string; label: string }[];
      for (const { id, label } of rows) if (checkOf(label) === "cv") ids.push(id);
      if (rows.length < 1000) return ids;
    }
  }

  return {
    workspaceId,

    /** Puts everyone who isn't finished in the list. It never asks the AI. */
    queue: async () => call<void>("queue_scores", { p_requirements: await forTheAi() }),

    /**
     * HR asked: people who waited for that, or who stopped after three tries,
     * go in the list. Everyone in the job when no people are named, and only
     * the ones who were checked before with `again`.
     */
    start: async (job: string, people: string[] | null, again: boolean) =>
      call<number>("start_scores", { p_requirements: await forTheAi(), p_job: job, p_people: people, p_again: again }),

    claim: (input: { most: number; seconds: number; now: boolean }) =>
      call<ScoreClaim>("claim_scores", { p_most: input.most, p_seconds: input.seconds, p_now: input.now }),

    release: (ticket: string, applications: string[], why: { problem?: ReadingProblem; hold?: { reason: HoldReason; seconds?: number }; key: AiKey }) =>
      call<void>("release_scores", {
        p_ticket: ticket,
        p_applications: applications,
        p_problem: why.problem ?? null,
        p_hold: why.hold?.reason ?? null,
        p_hold_seconds: why.hold?.seconds ?? null,
        p_key: why.key.savedAt,
      }),

    save: (ticket: string, application: string, result: Scoring) =>
      call<"saved" | "more" | "again" | "gone">("save_scores", { p_application: application, p_ticket: ticket, p_result: result }),

    progress: () => call<JobProgress[]>("scoring_progress"),
  };
}
