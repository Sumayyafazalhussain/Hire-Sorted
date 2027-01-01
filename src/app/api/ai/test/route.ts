import { openReadingStore } from "@/lib/ai/reading-store";
import { testAiKey } from "@/lib/ai/test-key";
import { answer, LOGGED_OUT, NOT_ADMIN, readRequest } from "@/lib/mail/request";

// "Test key" in Settings: asks the AI company about the saved key. When it
// works, CVs that were waiting for it go on.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const store = await openReadingStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    if (!store.isAdmin) return answer({ error: NOT_ADMIN }, 403);
    const saved = await store.readKey();
    if (!saved) return answer({ error: "No AI key is saved." }, 409);
    const problem = await testAiKey(saved.provider, saved.key);
    if (problem) return answer({ error: problem }, 422);
    await store.clearHold(saved.savedAt);
    return answer({ works: true });
  } catch {
    return answer({ error: "The key couldn’t be tested. Try again." }, 500);
  }
}
