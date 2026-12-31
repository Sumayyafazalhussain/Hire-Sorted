import { openCvStore } from "@/lib/cv/cv-store";
import { canImport, scanFile, scannerConnected, unscannedIsFine } from "@/lib/cv/scan";
import { isId, LOGGED_OUT } from "@/lib/mail/request";

// Opens one CV file. It checks who is asking and whether the file is safe,
// then sends the browser on to a link that works for 5 minutes.
export const maxDuration = 60;

/** A plain page, because this opens in a tab of its own. */
function say(title: string, text: string, status: number): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>` +
      `<body style="font:16px/1.5 system-ui,sans-serif;color:#1c2430;background:#f4f6f9;margin:0;padding:15vh 24px"><main style="max-width:32rem;margin:auto">` +
      `<h1 style="font-size:22px;margin:0 0 8px">${title}</h1><p style="margin:0">${text}</p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } },
  );
}

const UNSAFE = () => say("This file isn’t safe", "The virus scanner found something unsafe in it, so it was deleted.", 410);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const store = await openCvStore();
    if (!store) return say("You’re logged out", LOGGED_OUT, 401);
    const file = isId(id) ? await store.findFile(id) : null;
    if (!file) return say("This file isn’t here", "It may have been deleted. Close this tab and refresh All CVs.", 404);
    if (file.scan_status === "infected") return UNSAFE();
    if (file.scan_status === "pending") {
      if (scannerConnected()) {
        // It came in before there was a scanner. Scan it now.
        const answer = await scanFile(await store.readFile(file)).catch(() => "not-working" as const);
        if (answer === "unsafe") {
          await store.noteScan(file, "infected");
          return UNSAFE();
        }
        if (answer !== "clean") return say("This file is locked", "It hasn’t been scanned for viruses yet, and the scanner isn’t answering. Try again in a few minutes.", 503);
        await store.noteScan(file, "clean");
      } else if (!unscannedIsFine() || !canImport()) {
        return say("This file is locked", "It hasn’t been scanned for viruses yet. It opens once a virus scanner is connected.", 423);
      }
    }
    return new Response(null, { status: 303, headers: { Location: await store.linkTo(file), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return say("This file couldn’t be opened", "Something went wrong on our side. Close this tab and try again in a minute.", 500);
  }
}
