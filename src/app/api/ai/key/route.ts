import { testAiKey } from "@/lib/ai/test-key";
import { aiProviders, checkAiKey } from "@/lib/ai-providers";
import { getMembership, getUser } from "@/lib/auth";
import { answer, LOGGED_OUT, NOT_ADMIN, readRequest } from "@/lib/mail/request";
import { createClient } from "@/lib/supabase/server";

// "Test and save" in Settings: asks the AI company first, and saves only if
// the key works. The key goes straight to the database, which encrypts it.
// It's never written down anywhere else and never sent back.
export const maxDuration = 60;

const NOT_SAVED = "The key couldn’t be saved. Try again.";

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [user, membership] = await Promise.all([getUser(), getMembership()]);
    if (!user || !membership || membership.userId !== user.id) return answer({ error: LOGGED_OUT }, 401);
    if (membership.role !== "admin") return answer({ error: NOT_ADMIN }, 403);

    const provider = aiProviders.find((one) => one.id === body.provider)?.id;
    const key = typeof body.key === "string" ? body.key.trim() : "";
    if (!provider) return answer({ error: "Choose an AI company." }, 400);
    const unusable = checkAiKey(provider, key) ?? (key.length > 300 || !/^[\x21-\x7e]+$/.test(key) ? "This doesn’t look like an API key. Copy it again." : undefined);
    if (unusable) return answer({ error: unusable }, 400);

    const problem = await testAiKey(provider, key);
    if (problem) return answer({ error: problem }, 422);
    const supabase = await createClient();
    const { error } = await supabase.rpc("save_ai_key", { workspace_id: membership.workspace.id, provider, key });
    if (error) {
      console.error(`AI: saving a key was refused (${error.code}).`);
      return answer({ error: NOT_SAVED }, 500);
    }
    return answer({ saved: true });
  } catch {
    return answer({ error: NOT_SAVED }, 500);
  }
}
