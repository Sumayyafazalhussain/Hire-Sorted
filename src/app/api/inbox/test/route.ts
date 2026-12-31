import { openInboxStore } from "@/lib/mail/inbox-store";
import { connectProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, NOT_ADMIN, NOT_CONNECTED, readRequest } from "@/lib/mail/request";
import { savedConnection } from "@/lib/mail/saved-connection";
import { testConnection } from "@/lib/mail/test-connection";

// "Test connection" in Settings: signs in with the saved password.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const store = await openInboxStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    if (!store.isAdmin) return answer({ error: NOT_ADMIN }, 403);
    const saved = await savedConnection(store.workspaceId);
    const password = saved && (await store.readPassword());
    if (!saved || !password) return answer({ error: NOT_CONNECTED }, 409);
    const test = await testConnection({ ...saved, password });
    if (!test.works) return answer({ error: test.error }, 422);
    return answer({ works: true, sending: test.sending });
  } catch {
    return answer({ error: connectProblem("ours", "") }, 500);
  }
}
