import { getMembership, getUser } from "@/lib/auth";
import { answer, LOGGED_OUT, NOT_ADMIN, readRequest } from "@/lib/mail/request";
import { createClient } from "@/lib/supabase/server";

// "Remove key" in Settings. The database deletes the encrypted key with it.
// Everything that was read from CVs stays.

const NOT_REMOVED = "The key couldn’t be removed. Try again.";

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [user, membership] = await Promise.all([getUser(), getMembership()]);
    if (!user || !membership || membership.userId !== user.id) return answer({ error: LOGGED_OUT }, 401);
    if (membership.role !== "admin") return answer({ error: NOT_ADMIN }, 403);
    const supabase = await createClient();
    const { error } = await supabase.from("ai_keys").delete().eq("workspace_id", membership.workspace.id);
    if (error) {
      console.error(`AI: removing a key was refused (${error.code}).`);
      return answer({ error: NOT_REMOVED }, 500);
    }
    return answer({ removed: true });
  } catch {
    return answer({ error: NOT_REMOVED }, 500);
  }
}
