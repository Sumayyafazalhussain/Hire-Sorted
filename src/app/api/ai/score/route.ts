import { openScoreStore } from "@/lib/ai/score-store";
import { answer, asIds, isId, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// "Score 12 people" for a closed job, "Check 12 people again" after a changed
// requirement, and "Try again" for people who stopped after three tries. It
// only puts them in the list. Opening a page never does this.
export async function POST(request: Request) {
  const body = await readRequest(request, 50_000);
  if (body instanceof Response) return body;
  const people = body.people === undefined ? null : asIds(body.people, 1000);
  if (!isId(body.job) || (body.people !== undefined && !people)) return answer({ error: "This request isn’t complete." }, 400);
  try {
    const store = await openScoreStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    return answer({ count: await store.start(body.job, people, body.again === true) });
  } catch {
    return answer({ error: "That didn’t work. Try again." }, 500);
  }
}
