import { openInboxStore } from "@/lib/mail/inbox-store";
import { problemFrom } from "@/lib/mail/connect";
import { listSkipped } from "@/lib/mail/load-emails";
import { checkProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, NOT_CONNECTED, readRequest } from "@/lib/mail/request";

// "Look at them": reads the emails with files that weren't added, live from
// the mailbox. They're shown once and not saved.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const store = await openInboxStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const result = await listSkipped(store);
    return result ? answer(result) : answer({ error: NOT_CONNECTED }, 409);
  } catch (error) {
    return answer({ error: checkProblem(problemFrom(error)) }, 502);
  }
}
