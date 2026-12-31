import { revalidatePath } from "next/cache";
import { openCvStore } from "@/lib/cv/cv-store";
import { answer, asIds, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// Deletes people for good: their files, text, jobs and records, and the
// sender and subject of their emails. There's no way back.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request, 60_000);
  if (body instanceof Response) return body;
  const people = asIds(body.people, 500);
  if (!people?.length) return answer({ error: "Choose at least one person, and at most 500." }, 400);
  try {
    const store = await openCvStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const deleted = await store.deletePeople(people);
    revalidatePath("/", "layout");
    return answer({ deleted });
  } catch {
    return answer({ error: "Not everything could be deleted. Some files may be gone already. Press Delete again to finish." }, 500);
  }
}
