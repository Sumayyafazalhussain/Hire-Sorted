import { openCvStore } from "@/lib/cv/cv-store";
import { MAX_FILES } from "@/lib/cv/limits";
import { canImport, NO_SCANNER } from "@/lib/cv/scan";
import { cleanFileName } from "@/lib/mail/clean-text";
import { answer, isId, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Prepares an upload: one link for each file. The browser sends the files
// straight to the private storage, because Vercel lets a request carry only
// 4.5 MB. Then /api/cv/next checks each one before anything is saved.

export async function POST(request: Request) {
  const body = await readRequest(request, 60_000);
  if (body instanceof Response) return body;
  if (!canImport()) return answer({ error: NO_SCANNER }, 409);
  const names = Array.isArray(body.files) ? body.files.map((name) => cleanFileName(name) || "CV") : [];
  const job = body.job === null ? null : isId(body.job) ? body.job : undefined;
  if (names.length === 0 || names.length > MAX_FILES || job === undefined) {
    return answer({ error: `Choose between 1 and ${MAX_FILES} files.` }, 400);
  }
  try {
    const store = await openCvStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const started = await store.startUpload(job, names);
    if (started === "no-job") return answer({ error: "This job is closed or was deleted. Choose another one." }, 409);
    if (started === "too-many") return answer({ error: "Many files are still waiting. Let those finish first." }, 409);
    return answer(started);
  } catch {
    return answer({ error: "The upload couldn’t start. Try again in a minute." }, 500);
  }
}
