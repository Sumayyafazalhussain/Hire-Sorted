import { getMembership, getUser } from "@/lib/auth";
import { checkInboxForm } from "@/lib/inbox-rules";
import { connectProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, NOT_ADMIN, readRequest } from "@/lib/mail/request";
import { saveConnection, testConnection } from "@/lib/mail/test-connection";

// "Test and connect" in Settings: signs in first, and saves only if that
// worked. The password goes straight to the database, which encrypts it.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [user, membership] = await Promise.all([getUser(), getMembership()]);
    if (!user || !membership || membership.userId !== user.id) return answer({ error: LOGGED_OUT }, 401);
    if (membership.role !== "admin") return answer({ error: NOT_ADMIN }, 403);

    const { values, errors } = checkInboxForm(body);
    if (errors) return answer({ errors }, 400);
    const test = await testConnection(values);
    if (!test.works) return answer({ error: test.error, field: test.field }, 422);
    if (!(await saveConnection(membership.workspace.id, values, test.password))) {
      return answer({ error: connectProblem("ours", values.host) }, 500);
    }
    return answer({ connected: true, sending: test.sending });
  } catch {
    return answer({ error: connectProblem("ours", "") }, 500);
  }
}
