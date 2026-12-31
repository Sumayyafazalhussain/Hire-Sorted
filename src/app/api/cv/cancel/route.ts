import { openCvStore } from "@/lib/cv/cv-store";
import { answer, asIds, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Stops imports after the CVs being read right now. What's done stays.

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  const imports = asIds(body.imports, 20);
  if (!imports?.length) return answer({ error: "This request isn’t complete." }, 400);
  try {
    const store = await openCvStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    await store.cancel(imports);
    return answer({ imports: await store.progress(imports) });
  } catch {
    return answer({ error: "It couldn’t be stopped. Try again." }, 500);
  }
}
