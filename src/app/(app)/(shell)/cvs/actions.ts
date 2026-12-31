"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { inventedDataOn } from "@/lib/invented-data-server";
import { isId } from "@/lib/mail/request";
import { createClient } from "@/lib/supabase/server";

const INVENTED_ON = "Nothing was changed, because invented data is switched on. Switch it off first.";
const NOT_ADDED = "They weren’t added to the job. Try again in a minute.";

/**
 * Adds someone from All CVs to an open job, with the status New. Uses the
 * person's own pass, so the database checks that both are in their workspace.
 */
export async function addToJob(input: { person: unknown; job: unknown }): Promise<{ done?: boolean; error?: string }> {
  const { workspace } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };
  const { person, job } = input ?? {};
  if (!isId(person) || !isId(job)) return { error: NOT_ADDED };

  const supabase = await createClient();
  const { data: open, error: jobError } = await supabase
    .from("jobs")
    .select("id")
    .eq("workspace_id", workspace.id)
    .eq("id", job)
    .eq("status", "open")
    .maybeSingle();
  if (jobError) return { error: NOT_ADDED };
  if (!open) {
    revalidatePath("/", "layout");
    return { error: "This job is closed or was deleted. Choose another one." };
  }

  const { error } = await supabase
    .from("applications")
    .insert({ workspace_id: workspace.id, job_id: job, candidate_id: person });
  revalidatePath("/", "layout");
  // Already in this job, for example after a double click. That's what they wanted.
  if (error && error.code !== "23505") {
    return { error: error.code === "23503" ? "This person was deleted, so they can’t be added." : NOT_ADDED };
  }
  return { done: true };
}
