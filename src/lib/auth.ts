import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

// The one place that decides who is signed in and which workspace they use.
// Every app page, layout and server action calls requireUser() or
// requireWorkspace() itself, on the server. The proxy only saves signed-out
// visitors a trip; it isn't the lock.

export type SignedInUser = {
  id: string;
  email: string;
  /** The name typed at sign up. Used until the workspace has its own copy. */
  signupName: string;
};

export type WorkspaceDetails = {
  id: string;
  name: string;
  industry: string;
  size: string;
  country: string;
  retentionMonths: number;
};

export type Membership = {
  role: "admin" | "recruiter";
  /** The name shown in the app and at the end of emails. */
  fullName: string;
  workspace: WorkspaceDetails;
};

/**
 * The signed-in person, or null. This asks Supabase rather than only reading
 * the cookie, so a sign-in that was ended (by logging out elsewhere or
 * changing the password) stops working straight away on our pages.
 * `cache` makes it run once per request, however many places ask.
 */
export const getUser = cache(async (): Promise<SignedInUser | null> => {
  // Always at request time: Supabase reads the clock to check the pass.
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const metadata = data.user.user_metadata as { full_name?: unknown } | undefined;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    signupName: typeof metadata?.full_name === "string" ? metadata.full_name.trim() : "",
  };
});

/**
 * The person's workspace and role, read through the database rules with the
 * pass in their cookie. Use it together with getUser(), which checks that
 * the sign-in is still live.
 */
export const getMembership = cache(async (): Promise<(Membership & { userId: string }) | null> => {
  await io();
  const supabase = await createClient();
  // Reads the person's id from the pass without a trip to Supabase, so this
  // can run at the same time as getUser().
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data, error } = await supabase
    .from("members")
    .select("role, full_name, workspace:workspaces (id, name, industry, size, country, retention_months)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Couldn't load your workspace. Refresh the page to try again.");
  if (!data) return null;

  const row = data as {
    role: "admin" | "recruiter";
    full_name: string;
    workspace: WorkspaceRow | WorkspaceRow[] | null;
  };
  const workspace = Array.isArray(row.workspace) ? row.workspace[0] : row.workspace;
  if (!workspace) return null;
  return {
    userId,
    role: row.role,
    fullName: row.full_name,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      industry: workspace.industry,
      size: workspace.size,
      country: workspace.country,
      retentionMonths: workspace.retention_months,
    },
  };
});

type WorkspaceRow = {
  id: string;
  name: string;
  industry: string;
  size: string;
  country: string;
  retention_months: number;
};

/**
 * Whether the signed-in person has chosen a password. Confirming an email
 * erases any earlier password (see the forget_unproven_passwords migration),
 * so the answer is no between the 6-digit code and choosing one.
 */
export async function hasPassword(supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_password");
  if (error || typeof data !== "boolean") {
    throw new Error("Couldn't check your account. Refresh the page to try again.");
  }
  return data;
}

/** Signed-out people go to log in. */
export const requireUser = cache(async (): Promise<SignedInUser> => {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
});

/** Signed-out people go to log in. People without a workspace go to set one up. */
export const requireWorkspace = cache(async (): Promise<Membership & { user: SignedInUser }> => {
  // Both trips to Supabase at once: the sign-in check and the workspace.
  const membershipOrError = getMembership().catch((error: unknown) => error as Error);
  const user = await requireUser();
  const membership = await membershipOrError;
  if (membership instanceof Error) throw membership;
  if (!membership || membership.userId !== user.id) redirect("/create-workspace");
  return { role: membership.role, fullName: membership.fullName, workspace: membership.workspace, user };
});
