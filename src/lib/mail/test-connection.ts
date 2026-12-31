import "server-only";

import type { InboxForm } from "@/lib/inbox-rules";
import { createClient } from "@/lib/supabase/server";
import { cleanAppPassword, problemFrom, testReading, testSending, type SendingPort } from "./connect";
import { connectProblem, problemField } from "./problems";

export type TestResult =
  | { works: true; /** False when only signing in to send didn't work. */ sending: boolean; password: string }
  | { works: false; error: string; field: "password" | "host" | null };

const TOO_MANY = "You’ve tested connections 10 times in a few minutes. Wait 15 minutes and try again.";

/**
 * Signs in to read, then to send, and changes nothing. Call it only after
 * checking who is asking: the database counts the tests of each person.
 */
export async function testConnection(form: InboxForm): Promise<TestResult> {
  const supabase = await createClient();
  const { data: allowed, error } = await supabase.rpc("start_connection_test");
  if (error) return { works: false, error: connectProblem("ours", form.host), field: null };
  if (!allowed) return { works: false, error: TOO_MANY, field: null };

  const signIn = { email: form.email, password: cleanAppPassword(form.password) };
  try {
    await testReading({ host: form.host, ...signIn });
  } catch (error) {
    const problem = problemFrom(error);
    return { works: false, error: connectProblem(problem, form.host), field: problemField(problem) };
  }
  let sending = true;
  try {
    await testSending({ host: form.smtpHost, port: Number(form.smtpPort) as SendingPort, ...signIn });
  } catch {
    sending = false;
  }
  return { works: true, sending, password: signIn.password };
}

/** Saves the connection with the person's own pass. The database encrypts the password. */
export async function saveConnection(workspaceId: string, form: InboxForm, password: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("connect_inbox", {
    workspace_id: workspaceId,
    email: form.email,
    imap_host: form.host,
    imap_port: 993,
    password,
    smtp_host: form.smtpHost,
    smtp_port: Number(form.smtpPort),
  });
  if (error) console.error(`Inbox: the database refused connect_inbox (${error.code}).`);
  return !error;
}
