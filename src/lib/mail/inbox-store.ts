import "server-only";

import { createClient as createSupabase } from "@supabase/supabase-js";
import { getMembership, getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MailError, type MailProblem } from "./problems";

// The only file that uses SUPABASE_SECRET_KEY, the key that passes every
// database rule. It can do just what's listed here: read the inbox password,
// save emails and their jobs, and note how a check went.
//
// There's one way in, openInboxStore(). It checks who is signed in and which
// workspace is theirs, on every request, and everything it gives back only
// works on that workspace. A workspace id sent by the browser is never used.

export type StoredEmail = {
  fingerprint: string;
  uid: number;
  from_name: string | null;
  from_email: string;
  subject: string;
  received_at: string;
  attachments: { name: string; type: "pdf" | "word" | "image"; size: number }[];
  job_id: string | null;
  match: "strong" | "possible" | null;
  matched_in: "subject" | "file" | "text" | null;
  problem: "link" | null;
};
/** An email that isn't saved. Only its number and code go along, nothing it says. */
export type PassedEmail = Pick<StoredEmail, "fingerprint" | "uid" | "job_id" | "match" | "matched_in">;

export type StartedCheck = {
  answer: "started";
  connection: string;
  email: string;
  host: string;
  uidValidity: string | null;
  lastUid: number | null;
  full: boolean;
};
type StartRow = {
  answer: "started" | "none" | "busy" | "fresh" | "stopped";
  connection: string;
  email: string;
  host: string;
  uid_validity: string | number | null;
  last_uid: number | null;
  full: boolean;
};

export type InboxStore = NonNullable<Awaited<ReturnType<typeof openInboxStore>>>;

/** The database's own message could repeat what was sent, so only its code is written down. */
function refused(name: string, code: string): never {
  console.error(`Inbox: the database refused ${name} (${code}).`);
  throw new MailError("ours");
}

/** Null when nobody is signed in, or they have no workspace. */
export async function openInboxStore() {
  const [user, membership] = await Promise.all([getUser(), getMembership()]);
  if (!user || !membership || membership.userId !== user.id) return null;

  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local.");
  const supabase = createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const workspaceId = membership.workspace.id;

  async function call<T>(name: string, values: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase.rpc(name, { p_workspace: workspaceId, ...values });
    if (error) refused(name, error.code);
    return data as T;
  }

  return {
    workspaceId,
    isAdmin: membership.role === "admin",

    /** The inbox's app password. Never send it to the browser or write it to a log. */
    async readPassword(): Promise<string | null> {
      const { data, error } = await supabase.rpc("read_inbox_password", { workspace_id: workspaceId });
      if (error) refused("read_inbox_password", error.code);
      return typeof data === "string" && data ? data : null;
    },

    async startCheck(auto: boolean): Promise<StartedCheck | { answer: "none" | "busy" | "fresh" | "stopped" }> {
      const row = await call<StartRow>("start_inbox_check", { p_auto: auto });
      if (row.answer !== "started") return { answer: row.answer };
      return {
        answer: "started",
        connection: row.connection,
        email: row.email,
        host: row.host,
        uidValidity: row.uid_validity === null ? null : String(row.uid_validity),
        lastUid: row.last_uid,
        full: row.full,
      };
    },

    /** Saves one group. `saved` is false when the inbox was disconnected meanwhile. */
    saveEmails(input: {
      connection: string;
      uidValidity: string;
      lastUid: number;
      first: boolean;
      backTo: string | null;
      keep: StoredEmail[];
      passed: (PassedEmail & { has_file: boolean })[];
      unreadable: number;
    }): Promise<{ saved: boolean; added: number }> {
      return call("save_inbox_emails", {
        p_connection: input.connection,
        p_uid_validity: input.uidValidity,
        p_last_uid: input.lastUid,
        p_first: input.first,
        p_back_to: input.backTo,
        p_emails: [
          ...input.keep.map((email) => ({ ...email, keep: true, has_file: false })),
          ...input.passed.map((email) => ({ ...email, keep: false })),
        ],
        p_unreadable: input.unreadable,
      });
    },

    finishCheck: (connection: string, problem: MailProblem | null) =>
      call<void>("finish_inbox_check", { p_connection: connection, p_error: problem }),

    /** Which of these aren't saved. Also corrects the number of skipped emails. */
    countSkipped: (connection: string, fingerprints: string[], unreadable: number) =>
      call<string[]>("count_skipped_files", { p_connection: connection, p_fingerprints: fingerprints, p_unreadable: unreadable }),

    addSkipped: (connection: string, uidValidity: string, email: StoredEmail) =>
      call<boolean>("add_skipped_email", { p_connection: connection, p_uid_validity: uidValidity, p_email: email }),

    /** Emails still waiting in the Inbox. Read with the person's own pass, not the secret key. */
    async emailsToMatch<Row extends { id: string }>(): Promise<Row[]> {
      const own = await createClient();
      const rows: Row[] = [];
      for (let last = ""; ; ) {
        let query = own
          .from("inbox_messages")
          .select("id, subject, attachments, job_id, match, matched_in")
          .eq("workspace_id", workspaceId)
          .is("removed_at", null)
          .is("outcome", null)
          .order("id")
          .limit(1000);
        if (last) query = query.gt("id", last);
        const { data, error } = await query;
        if (error) refused("reading inbox_messages", error.code);
        const page = data as unknown as Row[];
        rows.push(...page);
        if (page.length < 1000) return rows;
        last = page[page.length - 1].id;
      }
    },

    updateMatches: (matches: { id: string; job_id: string | null; match: StoredEmail["match"]; matched_in: StoredEmail["matched_in"] }[]) =>
      call<void>("update_inbox_matches", { p_matches: matches }),
  };
}
