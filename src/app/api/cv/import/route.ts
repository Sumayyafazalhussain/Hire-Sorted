import { openCvStore } from "@/lib/cv/cv-store";
import { MAX_EMAILS } from "@/lib/cv/limits";
import { canImport, NO_SCANNER } from "@/lib/cv/scan";
import { asIds, answer, isId, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Puts emails on the import list. The work itself is done by /api/cv/next.

export async function POST(request: Request) {
  const body = await readRequest(request, 60_000);
  if (body instanceof Response) return body;
  if (!canImport()) return answer({ error: NO_SCANNER }, 409);
  const emails = asIds(body.emails, MAX_EMAILS);
  if (!emails?.length || !isId(body.job)) return answer({ error: "Choose a job and at least one email." }, 400);
  try {
    const store = await openCvStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const started = await store.startImport(body.job, emails);
    if (started.answer === "no-job") return answer({ error: "This job is closed or was deleted. Choose another one." }, 409);
    // Everything chosen is already imported, or on the list.
    if (started.answer !== "started") return answer({ nothing: true });
    return answer({ import: started.import, total: started.total });
  } catch {
    return answer({ error: "The import couldn’t start. Nothing changed. Try again in a minute." }, 500);
  }
}
