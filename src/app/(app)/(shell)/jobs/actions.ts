"use server";

import { revalidatePath } from "next/cache";
import { getUser, requireWorkspace } from "@/lib/auth";
import { inventedDataOn } from "@/lib/invented-data-server";
import { checkJob, CODE_TAKEN, freeCodeLike, type JobErrors, type JobValues } from "@/lib/job-rules";
import { rematchEmails } from "@/lib/mail/rematch";
import { checkOf } from "@/lib/requirements";
import { createClient } from "@/lib/supabase/server";

// Saving jobs. Each action checks who is asking and their workspace on the
// server first, then every field. The database rules check again: a person
// can only reach the jobs of their own workspace.

const INVENTED_ON = "Nothing was saved, because invented data is switched on. Switch it off first.";
const NOT_SAVED = "The job wasn’t saved. Nothing you typed is lost. Try again in a minute.";
const LOGGED_OUT = "You’ve been logged out, so the job wasn’t saved. Log in again in another tab, then save it here.";
const NOT_CHANGED = "That didn’t work, so nothing changed. Try again in a minute.";
const GONE = "This job was already deleted.";

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Who would have to be checked again by the AI after this change, and for what. */
export type CheckAgain = {
  people: number;
  /** New requirements, or ones with other words. */
  requirements: string[];
  /** Which of their jobs are relevant depends on the job's title. */
  title: boolean;
};

export type SaveJobResult = {
  saved?: boolean;
  /** Nothing is saved yet. Ask first, then save again with `confirmed`. */
  ask?: CheckAgain;
  /** Shown under the fields they belong to. */
  errors?: JobErrors;
  /** Shown at the bottom of the form. */
  error?: string;
  /** A free code to offer when the chosen one is taken. */
  freeCode?: string;
};

export type JobChangeResult = { done?: boolean; error?: string };

const sameWords = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What changing this job would cost in new checks. Null when nobody has to be checked again. */
async function checkAgain(supabase: Awaited<ReturnType<typeof createClient>>, workspaceId: string, id: string, values: JobValues): Promise<CheckAgain | null> {
  const [old, scored] = await Promise.all([
    supabase.from("jobs").select("title, requirements:job_requirements (label)").eq("workspace_id", workspaceId).eq("id", id).maybeSingle(),
    supabase
      .from("scorings")
      .select("application_id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("job_id", id)
      .not("reading_id", "is", null)
      .in("status", ["done", "paused", "failed"]),
  ]);
  if (old.error || scored.error) throw new Error("The scores of this job couldn't be counted.");
  // Saving says it when the job was deleted.
  if (!old.data || !scored.count) return null;
  const before = old.data.requirements as { label: string }[];
  const requirements = values.requirements.filter((r) => checkOf(r.label) === "cv" && !before.some((b) => sameWords(b.label, r.label))).map((r) => r.label);
  const title = !sameWords(old.data.title as string, values.title);
  return requirements.length > 0 || title ? { people: scored.count, requirements, title } : null;
}

/**
 * Adds or changes a job together with its requirements: all of it is saved,
 * or none of it. The form chooses a new job's id once, so a double click or
 * a repeat call can't add the job twice.
 *
 * When people who have a score would have to be checked again, nothing is
 * saved until HR has seen how many.
 */
export async function saveJob(input: unknown): Promise<SaveJobResult> {
  // Going to the login page would lose everything typed in the form.
  if (!(await getUser())) return { error: LOGGED_OUT };
  const { workspace } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };

  const { id: rawId, isNew, confirmed } = (input ?? {}) as { id?: unknown; isNew?: unknown; confirmed?: unknown };
  const id = text(rawId);
  if (!isId(id)) return { error: NOT_SAVED };
  const { values, errors } = checkJob(input);
  if (errors) return { errors };

  const supabase = await createClient();
  if (isNew !== true && confirmed !== true) {
    try {
      const ask = await checkAgain(supabase, workspace.id, id, values);
      if (ask) return { ask };
    } catch {
      return { error: NOT_SAVED };
    }
  }
  const { error } = await supabase.rpc("save_job", {
    p_workspace: workspace.id,
    p_job: id,
    p_new: isNew === true,
    p_code: values.code,
    p_title: values.title,
    p_city: values.city,
    p_description: values.description,
    p_min_years: values.min,
    p_max_years: values.max,
    p_requirements: values.requirements.map((r) => (isId(r.id) ? r : { label: r.label, kind: r.kind })),
  });

  if (error) {
    // Two jobs in a workspace can't share a code. The database has the last
    // word, because someone else may have taken it a moment ago.
    if (error.code === "23505" && error.message.includes("jobs_workspace_id_code_key")) {
      const { data } = await supabase.from("jobs").select("code").eq("workspace_id", workspace.id);
      revalidatePath("/", "layout");
      return {
        errors: { code: CODE_TAKEN },
        freeCode: data ? freeCodeLike(values.code, data.map((job) => job.code as string)) : undefined,
      };
    }
    // Deleted since the form opened, or not this workspace's job.
    if (error.code === "P0002") {
      revalidatePath("/", "layout");
      return { error: "This job was deleted, so it can’t be changed. Copy what you need, then add it as a new job." };
    }
    return { error: NOT_SAVED };
  }

  await rematchEmails();
  revalidatePath("/", "layout");
  return { saved: true };
}

/** Closes or reopens a job. */
export async function setJobStatus(input: { id: unknown; status: unknown }): Promise<JobChangeResult> {
  const { workspace } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };
  const id = text(input?.id);
  const status = text(input?.status);
  if (!isId(id) || (status !== "open" && status !== "closed")) return { error: NOT_CHANGED };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update({ status })
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .select("id");
  if (error) return { error: NOT_CHANGED };
  await rematchEmails();
  revalidatePath("/", "layout");
  return data.length ? { done: true } : { error: GONE };
}

/** Deletes a job with its requirements, scores and statuses, for good. CVs stay. */
export async function deleteJob(input: { id: unknown }): Promise<JobChangeResult> {
  const { workspace } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };
  const id = text(input?.id);
  if (!isId(id)) return { error: NOT_CHANGED };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .select("id");
  if (error) return { error: NOT_CHANGED };
  await rematchEmails();
  revalidatePath("/", "layout");
  return data.length ? { done: true } : { error: GONE };
}
