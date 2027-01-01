import { openReadingStore } from "@/lib/ai/reading-store";
import { workOnReadings } from "@/lib/ai/reading-work";
import { openScoreStore } from "@/lib/ai/score-store";
import { workOnScores } from "@/lib/ai/score-work";
import type { NextAnswer } from "@/lib/ai/scores";
import { openCvStore } from "@/lib/cv/cv-store";
import { answer, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Reads the next few CVs with the company's AI key. When none are left, it
// scores the next few people for their jobs. An open page calls this again
// and again until nothing is left. Vercel allows 5 minutes.
export const maxDuration = 180;

export async function POST(request: Request) {
  const started = Date.now();
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  try {
    const [store, files, scores] = await Promise.all([openReadingStore(), openCvStore(), openScoreStore()]);
    if (!store || !files || !scores || store.workspaceId !== files.workspaceId || store.workspaceId !== scores.workspaceId) return answer({ error: LOGGED_OUT }, 401);
    const input = { now: body.now === true, opened: body.opened === true };
    const reading = await workOnReadings(store, files, input);
    // One kind of work in each request, so an answer never takes too long.
    const readNow = !input.opened && (reading.answer === "more" || reading.answer === "busy" || reading.answer === "no-key");
    const scoring = readNow
      ? { answer: "idle" as const, jobs: reading.answer === "no-key" ? [] : await scores.progress() }
      : await workOnScores(scores, files, await store.readKey(), { ...input, started });
    return answer({ ...reading, scoring } satisfies NextAnswer);
  } catch {
    return answer({ error: "Something went wrong on our side. HireSorted tries again by itself." }, 500);
  }
}
