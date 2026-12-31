import "server-only";

import { io } from "next/cache";
import { cache } from "react";
import { asProblemFiles, type ImportOutcome, type ProblemFile } from "@/lib/cv/outcomes";
import type { FileType, InboxDetails, InboxEmail } from "@/lib/fake-data";
import { asMailProblem } from "@/lib/mail/problems";
import { createClient } from "@/lib/supabase/server";

/** The most emails the Inbox shows at once. */
const SHOWN = 1000;

type ConnectionRow = {
  email: string;
  imap_host: string;
  smtp_host: string;
  smtp_port: number;
  last_checked_at: string | null;
  last_error: string | null;
  skipped_files: number;
  checked_back_to: string | null;
};
type EmailRow = {
  id: string;
  from_name: string | null;
  from_email: string;
  subject: string;
  received_at: string;
  attachments: { name: string; type: FileType }[];
  job_id: string | null;
  match: "strong" | "possible" | null;
  problem: "link" | "unreadable" | "not-cv" | null;
  outcome: EmailOutcome | null;
  file_problems: unknown;
};

/** How the last import of an email ended. */
export type EmailOutcome = Exclude<ImportOutcome, "same-file">;
export type LoadedEmail = InboxEmail & {
  outcome?: EmailOutcome;
  /** Files in it that weren't kept, and why. */
  problemFiles?: ProblemFile[];
  /** It's on the import list, or being imported right now. */
  waiting?: boolean;
};

export type InboxStart = {
  connection: { email: string; details: InboxDetails } | null;
  emails: LoadedEmail[];
  /** When the server read this. */
  loadedAt: string;
};

/**
 * The connected inbox and its emails, newest first. Read with the signed-in
 * person's own pass, so the database rules decide what comes back. The
 * password isn't in these tables. Call requireWorkspace() first.
 */
export const getInbox = cache(async (workspaceId: string): Promise<InboxStart> => {
  await io();
  const loadedAt = new Date().toISOString();
  const supabase = await createClient();
  const [connection, emails, waiting] = await Promise.all([
    supabase
      .from("email_connections")
      .select("email, imap_host, smtp_host, smtp_port, last_checked_at, last_error, skipped_files, checked_back_to")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    supabase
      .from("inbox_messages")
      .select("id, from_name, from_email, subject, received_at, attachments, job_id, match, problem, outcome, file_problems", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .is("removed_at", null)
      .order("received_at", { ascending: false })
      .order("id")
      .limit(SHOWN),
    supabase
      .from("import_items")
      .select("inbox_message_id")
      .eq("workspace_id", workspaceId)
      .in("status", ["waiting", "working"])
      .not("inbox_message_id", "is", null)
      .limit(SHOWN),
  ]);
  if (connection.error || emails.error || waiting.error) throw new Error("Couldn't load your inbox. Refresh the page to try again.");

  const row = connection.data as ConnectionRow | null;
  // Emails are deleted together with the connection. Nothing to show without one.
  if (!row) return { connection: null, emails: [], loadedAt };
  const onTheList = new Set(waiting.data.map((item) => item.inbox_message_id as string));
  return {
    connection: {
      email: row.email,
      details: {
        host: row.imap_host,
        smtpHost: row.smtp_host,
        smtpPort: row.smtp_port,
        lastCheckedAt: row.last_checked_at,
        problem: row.last_error === null ? null : (asMailProblem(row.last_error) ?? "ours"),
        skippedFiles: row.skipped_files,
        checkedBackTo: row.checked_back_to,
        hiddenEmails: Math.max(0, (emails.count ?? 0) - emails.data.length),
      },
    },
    emails: (emails.data as EmailRow[]).map((e) => ({
      id: e.id,
      from: { name: e.from_name || e.from_email || "Unknown sender", email: e.from_email },
      subject: e.subject || "(No subject)",
      receivedAt: e.received_at,
      daysAgo: 0,
      time: "",
      attachments: e.attachments.map(({ name, type }) => ({ name, type })),
      jobId: e.job_id,
      match: e.match,
      problem: e.problem ?? undefined,
      imported: e.outcome === "imported" || e.outcome === "merged",
      outcome: e.outcome ?? undefined,
      problemFiles: asProblemFiles(e.file_problems),
      waiting: onTheList.has(e.id),
    })),
    loadedAt,
  };
});
