import "server-only";

import type { InboxForm } from "@/lib/inbox-rules";
import { createClient } from "@/lib/supabase/server";

/** The saved servers and address, read with the person's own pass. The password isn't there. */
export async function savedConnection(workspaceId: string): Promise<Omit<InboxForm, "password"> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("email_connections")
    .select("email, imap_host, smtp_host, smtp_port")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw new Error("Couldn't load the inbox connection.");
  const row = data as { email: string; imap_host: string; smtp_host: string; smtp_port: number } | null;
  return row && { email: row.email, host: row.imap_host, smtpHost: row.smtp_host, smtpPort: String(row.smtp_port) };
}
