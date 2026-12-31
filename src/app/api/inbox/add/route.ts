import { openInboxStore } from "@/lib/mail/inbox-store";
import { problemFrom } from "@/lib/mail/connect";
import { addSkipped } from "@/lib/mail/load-emails";
import { checkProblem } from "@/lib/mail/problems";
import { answer, LOGGED_OUT, readRequest } from "@/lib/mail/request";

// "Add to Inbox": saves one email that wasn't added by itself. The browser
// only says which one. The server reads it again from the mailbox.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  const { uid, uidValidity, fingerprint } = body;
  if (
    !Number.isInteger(uid) ||
    (uid as number) < 1 ||
    (uid as number) > 0xffffffff ||
    typeof uidValidity !== "string" ||
    !/^\d{1,20}$/.test(uidValidity) ||
    typeof fingerprint !== "string" ||
    !/^[0-9a-f]{64}$/.test(fingerprint)
  ) {
    return answer({ error: "This request isn’t complete." }, 400);
  }
  try {
    const store = await openInboxStore();
    if (!store) return answer({ error: LOGGED_OUT }, 401);
    const result = await addSkipped(store, { uid: uid as number, uidValidity, fingerprint });
    if (result === "gone") {
      return answer({ error: "This email isn’t in the mailbox any more. Close this list and open it again." }, 404);
    }
    return answer({ added: true });
  } catch (error) {
    return answer({ error: checkProblem(problemFrom(error)) }, 502);
  }
}
