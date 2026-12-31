import { getMembership, getUser } from "@/lib/auth";
import { checkInboxForm } from "@/lib/inbox-rules";
import { connectProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, NOT_ADMIN, NOT_CONNECTED, readRequest } from "@/lib/mail/request";
import { savedConnection } from "@/lib/mail/saved-connection";
import { testConnection } from "@/lib/mail/test-connection";
import { createClient } from "@/lib/supabase/server";

// "Update app password" in Settings: tries the new one first, and keeps the
// old one if the mail server doesn't accept it.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [user, membership] = await Promise.all([getUser(), getMembership()]);
    if (!user || !membership || membership.userId !== user.id) return answer({ error: LOGGED_OUT }, 401);
    if (membership.role !== "admin") return answer({ error: NOT_ADMIN }, 403);

    const saved = await savedConnection(membership.workspace.id);
    if (!saved) return answer({ error: NOT_CONNECTED }, 409);
    const { values, errors } = checkInboxForm({ ...saved, password: body.password });
    if (errors?.password) return answer({ error: errors.password, field: "password" }, 400);
    const test = await testConnection(values);
    if (!test.works) return answer({ error: test.error, field: test.field }, 422);

    const supabase = await createClient();
    const { error } = await supabase.rpc("change_inbox_password", {
      workspace_id: membership.workspace.id,
      password: test.password,
    });
    if (error) return answer({ error: connectProblem("ours", saved.host) }, 500);
    return answer({ saved: true, sending: test.sending });
  } catch {
    return answer({ error: connectProblem("ours", "") }, 500);
  }
}
