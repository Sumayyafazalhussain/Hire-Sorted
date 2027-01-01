import { inflateRawSync } from "node:zlib";
import WordExtractor from "word-extractor";
import { READING } from "./limits";
import { Unreadable, type ReadResult } from "./read-result";
import { readStyles, visibleWords } from "./visible-word";

// Takes the words out of Word files. Runs only inside the reader's own
// thread (see reader-thread.ts).

// ---------------------------------------------------------------------------
// .docx: a zip file with XML inside. Only the parts with words are unpacked.
// ---------------------------------------------------------------------------

type Entry = { name: string; packed: number; method: number; locked: boolean; at: number };

/** The list of what's in the zip, from its end. */
function listZip(zip: Buffer): Entry[] {
  let end = zip.length - 22;
  for (const stop = Math.max(0, zip.length - 65_600); end >= stop; end--) if (zip.readUInt32LE(end) === 0x06054b50) break;
  if (end < 0 || zip.readUInt32LE(end) !== 0x06054b50) throw new Unreadable("damaged");
  const count = zip.readUInt16LE(end + 10);
  if (count > 5000) throw new Unreadable("limits");
  const entries: Entry[] = [];
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) throw new Unreadable("damaged");
    const name = zip.toString("utf8", at + 46, at + 46 + zip.readUInt16LE(at + 28));
    entries.push({
      name,
      locked: (zip.readUInt16LE(at + 8) & 1) === 1,
      method: zip.readUInt16LE(at + 10),
      packed: zip.readUInt32LE(at + 20),
      at: zip.readUInt32LE(at + 42),
    });
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}

function unpack(zip: Buffer, entry: Entry, most: number): Buffer {
  if (entry.locked) throw new Unreadable("password");
  if (entry.at + 30 > zip.length || zip.readUInt32LE(entry.at) !== 0x04034b50) throw new Unreadable("damaged");
  const start = entry.at + 30 + zip.readUInt16LE(entry.at + 26) + zip.readUInt16LE(entry.at + 28);
  const packed = zip.subarray(start, start + entry.packed);
  if (packed.length !== entry.packed) throw new Unreadable("damaged");
  if (entry.method === 0) {
    if (packed.length > most) throw new Unreadable("limits");
    return packed;
  }
  if (entry.method !== 8) throw new Unreadable("damaged");
  try {
    // The size the file claims isn't trusted. It stops at the limit.
    return inflateRawSync(packed, { maxOutputLength: most });
  } catch (error) {
    throw new Unreadable((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE" ? "limits" : "damaged");
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (_, decimal, hex, name) => {
    if (name) return ENTITIES[String(name).toLowerCase()];
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
  });

/** The words in Word's XML. Paragraphs, breaks and table cells become new lines. */
function wordsOf(xml: string): string {
  let text = "";
  // A text box is written twice, the second time for old versions of Word.
  const once = xml.replace(/<mc:Fallback[\s>][^]*?<\/mc:Fallback>/g, "");
  for (const [, tag, words] of once.matchAll(/<w:(t|tab|br|cr|p|tc)(?:\s[^<>]*)?(?:\/>|>(?:([^<]*)<\/w:t>)?)|<\/w:p>/g)) {
    if (tag === "t") text += decode(words ?? "");
    else if (tag === "tab") text += "\t";
    else if (!text.endsWith("\n")) text += "\n";
    if (text.length > READING.letters) throw new Unreadable("limits");
  }
  return text;
}

/** With `visibleOnly`, words nobody can see on the page are left out. */
export function readDocx(zip: Buffer, visibleOnly = false): ReadResult {
  let entries: Entry[];
  try {
    entries = listZip(zip);
  } catch (error) {
    if (error instanceof Unreadable) throw error;
    throw new Unreadable("damaged");
  }
  const body = entries.find((e) => e.name === "word/document.xml");
  // Excel, PowerPoint and plain zip files start the same way.
  if (!body) throw new Unreadable("unsupported");
  let left = READING.unpackedBytes;
  const read = (entry: Entry) => {
    const xml = unpack(zip, entry, left);
    left -= xml.length;
    if (left <= 0) throw new Unreadable("limits");
    return xml.toString("utf8");
  };
  // Many people put their name and address at the top of every page.
  const parts = [...entries.filter((e) => /^word\/header\d*\.xml$/.test(e.name)).slice(0, 6), body].map(read);
  const styles = entries.find((e) => e.name === "word/styles.xml");
  const looks = visibleOnly ? readStyles(styles ? read(styles) : "", parts) : null;
  let hidden = 0;
  const words = parts.map((xml) => {
    if (!looks) return wordsOf(xml);
    const seen = visibleWords(xml, looks, decode);
    hidden += seen.letters;
    return seen.text;
  });
  const text = [...new Set(words.slice(0, -1)), words.at(-1)].join("\n");
  if (text.length > READING.letters) throw new Unreadable("limits");
  return { type: "word", text, pages: 0, hidden };
}

// ---------------------------------------------------------------------------
// .doc: the format from before 2007
// ---------------------------------------------------------------------------

/** Names inside the file are written with two bytes for each letter. */
const holds = (file: Buffer, name: string) => file.includes(Buffer.from(name, "utf16le"));

export async function readDoc(file: Buffer): Promise<ReadResult> {
  // A new Word file with a password is wrapped in this format.
  if (holds(file, "EncryptedPackage")) throw new Unreadable("password");
  if (!holds(file, "WordDocument")) {
    // The list of what's inside is often at the end. Without it the file was cut
    // off. With it, it's another old Office file, such as Excel.
    const list = file.length >= 512 ? (file.readUInt32LE(48) + 1) * 512 : Infinity;
    throw new Unreadable(list + 128 > file.length ? "damaged" : "unsupported");
  }
  for (let at = 512; at + 12 < file.length; at += 512) {
    // The start of the document. One bit says it has a password.
    if (file.readUInt16LE(at) === 0xa5ec) {
      if (file.readUInt16LE(at + 10) & 0x0100) throw new Unreadable("password");
      break;
    }
  }
  let text: string;
  try {
    const document = await new WordExtractor().extract(file);
    text = [document.getHeaders({ includeFooters: false }), document.getBody(), document.getTextboxes()].filter(Boolean).join("\n");
  } catch {
    throw new Unreadable("damaged");
  }
  if (text.length > READING.letters) throw new Unreadable("limits");
  return { type: "word", text, pages: 0 };
}
