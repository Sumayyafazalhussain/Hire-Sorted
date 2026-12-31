"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasPassword, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { checkFullName } from "@/lib/validation";
import { checkCompany, type CompanyErrors } from "@/lib/workspace-options";

export type SetupErrors = CompanyErrors & { fullName?: string };

/**
 * Saves the new workspace with create_workspace, using the name from sign up.
 * Pressing twice, or sending the same call again, gives back the workspace
 * already made: the database allows one per person.
 */
export async function createWorkspace(
  input: unknown,
): Promise<{ error?: string; fieldErrors?: SetupErrors; name?: string }> {
  const user = await requireUser();
  const { details, errors } = checkCompany(input);
  // The name comes from sign up. The page asks for it only when that's missing.
  const typedName = (input as { fullName?: unknown } | null)?.fullName;
  const fullName = user.signupName || (typeof typedName === "string" ? typedName.trim() : "");
  const nameError = checkFullName(fullName);
  if (errors || nameError) return { fieldErrors: { ...errors, fullName: nameError } };

  const supabase = await createClient();
  let passwordChosen: boolean;
  try {
    passwordChosen = await hasPassword(supabase);
  } catch {
    return { error: "We couldn’t create the workspace. Try again in a minute." };
  }
  if (!passwordChosen) redirect("/verify-email");

  const { data: workspaceId, error } = await supabase.rpc("create_workspace", {
    name: details.name,
    industry: details.industry,
    size: details.size,
    country: details.country,
    full_name: fullName,
  });
  if (error || typeof workspaceId !== "string") {
    return { error: "We couldn’t create the workspace. Try again in a minute." };
  }

  // A repeat call returns the workspace made the first time, with its name.
  const { data: workspace } = await supabase.from("workspaces").select("name").eq("id", workspaceId).maybeSingle();
  revalidatePath("/", "layout");
  return { name: (workspace as { name?: string } | null)?.name ?? details.name };
}
