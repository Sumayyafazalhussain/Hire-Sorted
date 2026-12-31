"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasPassword, requireUser } from "@/lib/auth";
import { inventedDataOn } from "@/lib/invented-data-server";
import { checkInboxForm } from "@/lib/inbox-rules";
import type { Failed } from "@/lib/inbox-api";
import { saveConnection, testConnection, type TestResult } from "@/lib/mail/test-connection";
import { createClient } from "@/lib/supabase/server";
import { checkFullName } from "@/lib/validation";
import { checkCompany, type CompanyErrors } from "@/lib/workspace-options";

export type SetupErrors = CompanyErrors & { fullName?: string };

export type SetupResult = {
  error?: string;
  fieldErrors?: SetupErrors;
  /** The inbox didn't connect, so nothing was saved yet. */
  inbox?: Failed;
  /** The workspace is ready. */
  name?: string;
  /** How connecting went, when an inbox was given. */
  connected?: "yes" | "reading only" | "not saved";
};

/**
 * Saves the new workspace with create_workspace, using the name from sign up.
 * Pressing twice, or sending the same call again, gives back the workspace
 * already made: the database allows one per person.
 *
 * With `inboxInput`, the inbox is tested first. If it doesn't work, nothing
 * is saved, so the person can correct it or skip it.
 */
export async function createWorkspace(input: unknown, inboxInput?: unknown): Promise<SetupResult> {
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

  const inbox = inboxInput === undefined ? null : checkInboxForm(inboxInput);
  let test: Extract<TestResult, { works: true }> | null = null;
  if (inbox) {
    if (inbox.errors) return { inbox: { errors: inbox.errors } };
    if (await inventedDataOn()) {
      return { inbox: { error: "Invented data is switched on in this browser. Skip this step, and connect in Settings later." } };
    }
    const result = await testConnection(inbox.values);
    if (!result.works) return { inbox: { error: result.error, field: result.field } };
    test = result;
  }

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

  let connected: SetupResult["connected"];
  if (inbox && test) {
    const saved = await saveConnection(workspaceId, inbox.values, test.password);
    connected = !saved ? "not saved" : test.sending ? "yes" : "reading only";
  }

  // A repeat call returns the workspace made the first time, with its name.
  const { data: workspace } = await supabase.from("workspaces").select("name").eq("id", workspaceId).maybeSingle();
  revalidatePath("/", "layout");
  return { name: (workspace as { name?: string } | null)?.name ?? details.name, connected };
}
