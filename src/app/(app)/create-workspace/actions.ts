"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { checkCompany, type CompanyErrors } from "@/lib/workspace-options";

/**
 * Saves the new workspace with create_workspace, using the name from sign up.
 * Pressing twice, or sending the same call again, gives back the workspace
 * already made: the database allows one per person.
 */
export async function createWorkspace(
  input: unknown,
): Promise<{ error?: string; fieldErrors?: CompanyErrors; name?: string }> {
  const user = await requireUser();
  const { details, errors } = checkCompany(input);
  if (errors) return { fieldErrors: errors };

  const supabase = await createClient();
  const { data: workspaceId, error } = await supabase.rpc("create_workspace", {
    name: details.name,
    industry: details.industry,
    size: details.size,
    country: details.country,
    // Everyone gives their name at sign up. The email is a fallback that
    // should never be needed.
    full_name: user.signupName || user.email.split("@")[0] || "Admin",
  });
  if (error || typeof workspaceId !== "string") {
    return { error: "We couldn’t create the workspace. Try again in a minute." };
  }

  // A repeat call returns the workspace made the first time, with its name.
  const { data: workspace } = await supabase.from("workspaces").select("name").eq("id", workspaceId).maybeSingle();
  revalidatePath("/", "layout");
  return { name: (workspace as { name?: string } | null)?.name ?? details.name };
}
