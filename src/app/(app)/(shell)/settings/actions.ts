"use server";

import { revalidatePath } from "next/cache";
import {
  isTooManyTries,
  SOMETHING_WENT_WRONG,
  TOO_MANY_TRIES,
  weakPasswordMessage,
} from "@/lib/auth-messages";
import { requireWorkspace } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { passwordIsStrong } from "@/lib/validation";
import { checkCompany, type CompanyErrors } from "@/lib/workspace-options";

// Settings that save to the database. Each one checks who is asking on the
// server first, and the database rules check again: only the workspace's
// own admins can change or delete it.

const text = (value: unknown) => (typeof value === "string" ? value : "");
const ONLY_ADMINS = "Only the workspace owner can change this.";

/** Your name, shown in the menu and at the end of emails. */
export async function saveName(input: { name: unknown }): Promise<{ error?: string; name?: string }> {
  const { user, workspace } = await requireWorkspace();
  const name = text(input?.name).trim();
  if (!name) return { error: "Enter your name. Candidates see it at the end of emails." };
  if (name.length > 100) return { error: "Use 100 characters or fewer." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .update({ full_name: name })
    .eq("workspace_id", workspace.id)
    .eq("user_id", user.id)
    .select("full_name");
  if (error || !data?.length) return { error: SOMETHING_WENT_WRONG };

  // Also keep it with the login, for a workspace made later.
  await supabase.auth.updateUser({ data: { full_name: name } });
  revalidatePath("/", "layout");
  return { name };
}

/** Company name, industry, size and country. */
export async function saveCompany(
  input: unknown,
): Promise<{ error?: string; fieldErrors?: CompanyErrors; saved?: { name: string; industry: string; size: string; country: string } }> {
  const { workspace, role } = await requireWorkspace();
  if (role !== "admin") return { error: ONLY_ADMINS };
  const { details, errors } = checkCompany(input);
  if (errors) return { fieldErrors: errors };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .update(details)
    .eq("id", workspace.id)
    .select("name, industry, size, country");
  if (error) return { error: SOMETHING_WENT_WRONG };
  if (!data?.length) return { error: ONLY_ADMINS };
  revalidatePath("/", "layout");
  return { saved: data[0] as { name: string; industry: string; size: string; country: string } };
}

/** How many months to keep CVs of people who weren't hired. */
export async function saveRetention(input: { months: unknown }): Promise<{ error?: string; months?: number }> {
  const { workspace, role } = await requireWorkspace();
  if (role !== "admin") return { error: ONLY_ADMINS };
  const months = Number(input?.months);
  if (![6, 12, 18, 24].includes(months)) return { error: "Choose 6, 12, 18 or 24 months." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .update({ retention_months: months })
    .eq("id", workspace.id)
    .select("retention_months");
  if (error) return { error: SOMETHING_WENT_WRONG };
  if (!data?.length) return { error: ONLY_ADMINS };
  revalidatePath("/", "layout");
  return { months };
}

export type PasswordChangeResult = {
  error?: string;
  fieldErrors?: Partial<Record<"current" | "next" | "confirm", string>>;
  done?: boolean;
};

/**
 * Checks the current password first, then saves the new one and logs out
 * every other device. This device stays logged in.
 */
export async function changePassword(input: {
  current: unknown;
  next: unknown;
  confirm: unknown;
}): Promise<PasswordChangeResult> {
  const { user } = await requireWorkspace();
  const current = text(input?.current);
  const next = text(input?.next);
  const confirm = text(input?.confirm);

  const fieldErrors = {
    current: current ? undefined : "Enter your current password.",
    next: !passwordIsStrong(next)
      ? "Choose a password that meets both rules below."
      : next.length > 72
        ? "Use 72 characters or fewer."
        : next === current
          ? "Choose a password you haven’t used here before."
          : undefined,
    confirm: confirm === next ? undefined : "The two new passwords are different. Type it again.",
  };
  if (fieldErrors.current || fieldErrors.next || fieldErrors.confirm) return { fieldErrors };

  const supabase = await createClient();

  // Logging in again proves the current password. It also makes this
  // device's sign-in fresh, which Supabase can require for a password change.
  const { error: checkError } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (checkError) {
    if (isTooManyTries(checkError)) return { error: TOO_MANY_TRIES };
    if (checkError.code === "invalid_credentials" || checkError.status === 400) {
      return { fieldErrors: { current: "That isn’t your current password. Check it and try again." } };
    }
    return { error: SOMETHING_WENT_WRONG };
  }

  const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { next: weakPasswordMessage(error) } };
    if (error.code === "same_password") {
      return { fieldErrors: { next: "Choose a password you haven’t used here before." } };
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    return { error: SOMETHING_WENT_WRONG };
  }

  // Everywhere else is logged out. This device stays logged in.
  await supabase.auth.signOut({ scope: "others" });
  return { done: true };
}

/**
 * Deletes the workspace with everything in it. The login stays, so the
 * person can set up a new workspace.
 */
export async function deleteWorkspace(input: { typedName: unknown }): Promise<{ error?: string; done?: boolean }> {
  const { workspace, role } = await requireWorkspace();
  if (role !== "admin") return { error: "Only the workspace owner can delete it." };
  if (text(input?.typedName).trim().toLowerCase() !== workspace.name.trim().toLowerCase()) {
    return { error: `Type ${workspace.name} exactly to confirm.` };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("workspaces").delete().eq("id", workspace.id).select("id");
  if (error) return { error: SOMETHING_WENT_WRONG };
  if (!data?.length) return { error: "Only the workspace owner can delete it." };
  revalidatePath("/", "layout");
  return { done: true };
}
