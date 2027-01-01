import { openReadingStore } from "@/lib/ai/reading-store";
import { answer, asIds, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// "Try again" for CVs that stopped after three tries: for one person, or for
// everyone when no people are named. It only puts them back in the list.
export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  const people = body.people === undefined ? null : asIds(body.people, 200);
  if (body.people !== undefined && !people) return answer({ error: "This request isn’t complete." }, 400);
  try {
    const store = await openReadingStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    return answer({ count: await store.retry(people) });
  } catch {
    return answer({ error: "That didn’t work. Try again." }, 500);
  }
}
