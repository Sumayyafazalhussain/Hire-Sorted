import "server-only";

import { checkAiKey, type AiProviderId } from "@/lib/ai-providers";
import type { Job } from "@/lib/cv/experience";
import { StoreError, type StoredFile } from "@/lib/cv/cv-store";
import { openForMyWorkspace } from "@/lib/supabase/secret";
import type { Shown, ToCheck } from "./decide";
import type { CvDetails } from "./form";
import type { Note } from "./prepare";
import type { HoldReason, Progress, ReadingProblem } from "./readings";

// What the server's secret key is used for with the AI: reading the company's
// own AI key, the list of CVs to read, and saving what was read. Everything
// here only works on the workspace of the person who is signed in (see
// supabase/secret.ts).

/** Goes up when the saved answer changes, so an old one isn't used again. */
const ANSWER_VERSION = 1;
type KeptAnswer = CvDetails & { version: number };

/** A file that isn't in the list yet, or that belongs to someone who has such a file. */
export type UnsortedFile = {
  id: string;
  person: string;
  email: string | null;
  name: string;
  type: "pdf" | "word" | "image";
  text: string | null;
  sorted: boolean;
  chosen: boolean;
};

export type ClaimedReading = {
  id: string;
  file: StoredFile;
  person: Shown;
  /** The same file was read before, for someone else. */
  known: { answer: CvDetails; provider: AiProviderId; model: string } | null;
};
export type Claim =
  | { answer: "work"; ticket: string; items: ClaimedReading[] }
  | { answer: "busy" | "idle" | "no-key" }
  | { answer: "held"; reason: HoldReason; seconds: number | null };

export type Result = Shown & {
  answer: CvDetails;
  provider: AiProviderId;
  model: string;
  from_scan: boolean;
  notes: Note[];
  to_check: ToCheck[];
  current_job: string | null;
  city: string | null;
  years_experience: number | null;
  education: string | null;
  education_level: string | null;
  skills: string[];
  work_history: Job[];
};

export type AiKey = { provider: AiProviderId; key: string; savedAt: string };

/** Their own message could repeat what was sent, so only the code is written down. */
function refused(what: string, code: unknown): never {
  console.error(`AI: ${what} was refused (${typeof code === "string" || typeof code === "number" ? code : "no code"}).`);
  throw new StoreError();
}

export type ReadingStore = NonNullable<Awaited<ReturnType<typeof openReadingStore>>>;

/** Null when nobody is signed in, or they have no workspace. */
export async function openReadingStore() {
  const mine = await openForMyWorkspace();
  if (!mine) return null;
  const { supabase, workspaceId, isAdmin } = mine;

  async function call<T>(name: string, values: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.rpc(name, { p_workspace: workspaceId, ...values });
    if (error) refused(name, error.code);
    return data as T;
  }

  return {
    workspaceId,
    isAdmin,

    /** The company's key. It stays on the server, and is only ever sent to that AI company. Null when there is none. */
    async readKey(): Promise<AiKey | null> {
      for (let i = 0; i < 3; i++) {
        const row = await supabase.from("ai_keys").select("provider, key_last4, added_at").eq("workspace_id", workspaceId).maybeSingle();
        if (row.error) refused("finding the AI key", row.error.code);
        if (!row.data) return null;
        const secret = await supabase.rpc("read_ai_key", { workspace_id: workspaceId });
        if (secret.error) refused("reading the AI key", secret.error.code);
        const { provider, key_last4, added_at } = row.data as { provider: AiProviderId; key_last4: string; added_at: string };
        const key = secret.data as string | null;
        // Changed in between? A key may never go to another company.
        if (key && key.endsWith(key_last4) && checkAiKey(provider, key) === undefined) return { provider, key, savedAt: added_at };
      }
      return refused("reading the AI key", "changed");
    },

    /** The key works again, so nothing waits for it. */
    async clearHold(savedAt: string): Promise<void> {
      const { error } = await supabase
        .from("ai_keys")
        .update({ held_for: null, held_until: null, held_times: 0 })
        .eq("workspace_id", workspaceId)
        .eq("added_at", savedAt);
      if (error) refused("noting that the AI key works", error.code);
    },

    unsortedFiles: (people: number) => call<UnsortedFile[]>("unsorted_cv_files", { p_people: people }),
    queue: (files: { id: string; read: boolean }[]) => call<void>("queue_readings", { p_files: files }),

    async claim(input: { most: number; seconds: number; now: boolean }): Promise<Claim> {
      type Raw = Omit<ClaimedReading, "known"> & { known: { answer: KeptAnswer; provider: AiProviderId; model: string } | null };
      const claim = await call<Exclude<Claim, { answer: "work" }> | { answer: "work"; ticket: string; items: Raw[] }>("claim_readings", {
        p_most: input.most,
        p_seconds: input.seconds,
        p_now: input.now,
      });
      if (claim.answer !== "work") return claim;
      return { ...claim, items: claim.items.map((item) => ({ ...item, known: item.known?.answer.version === ANSWER_VERSION ? item.known : null })) };
    },

    release: (ticket: string, readings: string[], why: { problem?: ReadingProblem; hold?: { reason: HoldReason; seconds?: number }; key: AiKey }) =>
      call<void>("release_readings", {
        p_ticket: ticket,
        p_readings: readings,
        p_problem: why.problem ?? null,
        p_hold: why.hold?.reason ?? null,
        p_hold_seconds: why.hold?.seconds ?? null,
        p_key: why.key.savedAt,
      }),

    save: (ticket: string, reading: string, result: Result) =>
      call<"saved" | "older" | "gone">("save_reading", {
        p_reading: reading,
        p_ticket: ticket,
        p_result: { ...result, answer: { version: ANSWER_VERSION, ...result.answer } },
      }),

    /** Everyone, or only these people. Gives back how many CVs are tried again. */
    retry: (people: string[] | null) => call<number>("retry_readings", { p_people: people }),
    progress: () => call<Progress>("reading_progress"),
  };
}
