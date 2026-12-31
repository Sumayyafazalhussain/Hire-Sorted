import { openInboxStore } from "@/lib/mail/inbox-store";
import { checkInbox } from "@/lib/mail/load-emails";
import { checkProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Checks the connected inbox for new emails. A slow mail server only keeps
// this request waiting, not the page.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const store = await openInboxStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const result = await checkInbox(store, body.auto === true);
    return answer(result.answer === "problem" ? { ...result, error: checkProblem(result.problem) } : result);
  } catch {
    return answer({ error: checkProblem("ours") }, 500);
  }
}
