import { companies } from "@/lib/ai/companies";
import { AiError } from "@/lib/ai/company";
import { askForDraft, checkDraft, DRAFT } from "@/lib/ai/draft";
import { openReadingStore } from "@/lib/ai/reading-store";
import { note } from "@/lib/ai/reading-work";
import { draftProblemText } from "@/lib/ai/scores";
import { answer, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// "Draft with AI" in the job form. The draft only goes back to the form.
// Nothing is saved here.
export const maxDuration = 90;

const isYears = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 50;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const skills = typeof body.skills === "string" ? body.skills.trim() : "";
  const { minYears, maxYears } = body;
  if (!title || title.length > DRAFT.title || !skills || skills.length > DRAFT.skills || !isYears(minYears) || !isYears(maxYears) || minYears > maxYears) {
    return answer({ error: "Fill in the title, the years and the key skills first." }, 400);
  }
  try {
    const store = await openReadingStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const key = await store.readKey();
    if (!key) return answer({ error: "No AI key is added. An admin can add one in Settings." }, 409);
    try {
      return answer({ draft: checkDraft(await companies[key.provider].ask(key.key, "judge", askForDraft({ title, minYears, maxYears, skills }))) });
    } catch (error) {
      note("drafting a job", error, key.provider);
      return answer({ error: draftProblemText(error instanceof AiError ? error.problem : "ours", key.provider) }, 502);
    }
  } catch {
    return answer({ error: "Something went wrong on our side. Try again." }, 500);
  }
}
