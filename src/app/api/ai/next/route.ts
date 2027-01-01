import { openReadingStore } from "@/lib/ai/reading-store";
import { workOnReadings } from "@/lib/ai/reading-work";
import { openCvStore } from "@/lib/cv/cv-store";
import { answer, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Reads the next few CVs with the company's AI key. An open page calls this
// again and again until nothing is left. Vercel allows 5 minutes.
export const maxDuration = 180;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [store, files] = await Promise.all([openReadingStore(), openCvStore()]);
    if (!store || !files || store.workspaceId !== files.workspaceId) return answer({ error: LOGGED_OUT }, 401);
    return answer(await workOnReadings(store, files, { now: body.now === true, opened: body.opened === true }));
  } catch {
    return answer({ error: "Something went wrong on our side. HireSorted tries again by itself." }, 500);
  }
}
