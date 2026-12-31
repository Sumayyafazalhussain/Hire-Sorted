import { openCvStore } from "@/lib/cv/cv-store";
import { workOnImports } from "@/lib/cv/import-work";
import { answer, asIds, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Imports the next few CVs. An open page calls this again and again until
// nothing is left. It usually takes a few seconds. Vercel allows 5 minutes.
export const maxDuration = 180;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const store = await openCvStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    return answer(
      await workOnImports(store, {
        sending: asIds(body.sending ?? [], 20) ?? [],
        watch: asIds(body.watch ?? [], 20) ?? [],
        now: body.now === true,
        opened: body.opened === true,
      }),
    );
  } catch {
    return answer({ error: "Something went wrong on our side. HireSorted tries again by itself." }, 500);
  }
}
