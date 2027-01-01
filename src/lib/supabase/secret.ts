import "server-only";

import { createClient as createSupabase } from "@supabase/supabase-js";
import { getMembership, getUser } from "@/lib/auth";

// The only file that uses SUPABASE_SECRET_KEY, the key that passes every
// database rule.
//
// There's one way in, openForMyWorkspace(). It checks who is signed in and
// which workspace is theirs, on every request. A workspace id sent by the
// browser is never used. Four files build on it, and list everything the key
// is used for: mail/inbox-store.ts, cv/cv-store.ts, ai/reading-store.ts and
// ai/score-store.ts.

export type MyWorkspace = NonNullable<Awaited<ReturnType<typeof openForMyWorkspace>>>;

/** Null when nobody is signed in, or they have no workspace. */
export async function openForMyWorkspace() {
  const [user, membership] = await Promise.all([getUser(), getMembership()]);
  if (!user || !membership || membership.userId !== user.id) return null;

  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local.");
  return {
    supabase: createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }),
    userId: user.id,
    workspaceId: membership.workspace.id,
    isAdmin: membership.role === "admin",
  };
}
