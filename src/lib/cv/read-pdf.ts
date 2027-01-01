import { constants, inflateSync } from "node:zlib";
import { getDocumentProxy } from "unpdf";
import { READING } from "./limits";
import { Unreadable, type ReadResult } from "./read-result";
import { takeOutHidden } from "./visible-pdf";

// Takes the words out of a PDF, line by line. Runs only inside the reader's
// own thread (see reader-thread.ts), which is stopped when it takes too long.

/**
 * A PDF is packed in pieces. A small file can hold pieces that unpack to many
 * gigabytes, so each one is measured here first, with a limit. Pictures are
 * skipped: they aren't unpacked when only the words are read.
 */
function measureInside(bytes: Buffer) {
  let left = READING.unpackedBytes;
  for (let at = bytes.indexOf("stream"); at >= 0; at = bytes.indexOf("stream", at + 6)) {
    // "endstream" ends a piece.
    if (at >= 3 && bytes.toString("latin1", at - 3, at) === "end") continue;
    let start = at + 6;
    if (bytes[start] === 0x0d) start++;
    if (bytes[start] === 0x0a) start++;
    const about = bytes.toString("latin1", Math.max(0, at - 600), at);
    const own = about.slice(about.lastIndexOf(" obj") + 1);
    if (/\/Subtype\s*\/Image\b/.test(own)) continue;
    // Several packings on top of each other have no place in a CV.
    if ((own.match(/\/(?:FlateDecode|Fl|LZWDecode|LZW|RunLengthDecode|RL)\b/g) ?? []).length > 2) throw new Unreadable("limits");
    // How a packed piece starts.
    const [first, second] = [bytes[start], bytes[start + 1]];
    if ((first & 0x0f) !== 8 || ((first << 8) | second) % 31 !== 0) continue;
    try {
      left -= inflateSync(bytes.subarray(start), { maxOutputLength: left, finishFlush: constants.Z_SYNC_FLUSH }).length;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") throw new Unreadable("limits");
      // Damaged pieces are the PDF reader's business.
    }
    if (left <= 0) throw new Unreadable("limits");
  }
}

type TextItem = { str?: string; hasEOL?: boolean; transform?: number[] };

/** With `visibleOnly`, words nobody can see on the page are left out. */
export async function readPdf(bytes: Buffer, visibleOnly = false): Promise<ReadResult> {
  measureInside(bytes);

  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes), {
      // Only the words are needed, not the look.
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    });
  } catch (error) {
    throw new Unreadable((error as Error | null)?.name === "PasswordException" ? "password" : "damaged");
  }
  if (pdf.numPages > READING.pages) throw new Unreadable("limits");

  const pages: string[] = [];
  let letters = 0;
  let broken = 0;
  let hidden = 0;
  for (let number = 1; number <= pdf.numPages; number++) {
    let items: TextItem[];
    try {
      const page = await pdf.getPage(number);
      items = (await page.getTextContent()).items as TextItem[];
      if (visibleOnly && items.some((item) => item.str?.trim())) hidden += await takeOutHidden(page, items);
      page.cleanup();
    } catch {
      broken++;
      continue;
    }
    let text = "";
    let line: number | undefined;
    for (const item of items) {
      const y = item.transform?.[5];
      // A word further down the page starts a new line.
      if (item.str && y !== undefined && line !== undefined && Math.abs(y - line) > 3 && !text.endsWith("\n")) text += "\n";
      if (item.str && y !== undefined) line = y;
      text += item.str ?? "";
      if (item.hasEOL && !text.endsWith("\n")) text += "\n";
      if ((letters += item.str?.length ?? 0) > READING.letters) throw new Unreadable("limits");
    }
    pages.push(text);
  }
  if (broken === pdf.numPages) throw new Unreadable("damaged");
  return { type: "pdf", text: pages.join("\n\n"), pages: pdf.numPages, hidden };
}
