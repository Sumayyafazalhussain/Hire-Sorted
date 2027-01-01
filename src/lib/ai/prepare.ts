import "server-only";

import sharp from "sharp";
import { HEAD_BYTES, kindOf } from "@/lib/cv/file-kind";
import { READING } from "@/lib/cv/limits";
import { readFile } from "@/lib/cv/read-file";
import { isScan } from "@/lib/cv/sort-files";
import { cleanLine } from "@/lib/mail/clean-text";
import { AiError, type Question } from "./company";
import { MOST_LETTERS } from "./form";
import { takeOutPrivate } from "./private-details";
import { takeOutWordsForAi } from "./words-for-ai";

// Gets one CV ready to send. Only the CV goes: never the email it came with,
// the file's name, the company or any notes.
//
//   * A CV with words is sent as text. Words nobody can see, words written
//     for an AI, and private details are taken out first.
//   * A scan or a photo is sent as it is, because nothing can be taken out of
//     a picture. Only what the camera wrote into a photo goes, such as the
//     place it was taken.

export type Note = "hidden-text" | "for-ai" | "long";
export type Ready = {
  cv: NonNullable<Question["cv"]>;
  /** The words a person can see, to compare the answer with. Null for a scan. */
  words: string | null;
  notes: Note[];
};

/** A scan with more pages than this isn't only a CV. */
const SCAN_PAGES = 20;
/** Enough to read small print, and what the companies look at anyway. */
const PICTURE_SIDE = 2000;

/** Urdu and Arabic numbers become 0 to 9, so a number is found in any writing. */
const digits = (text: string) => text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

/** Cleans each line, and keeps the wide gaps that separate two things on one line. */
const cleanText = (text: string) =>
  digits(text.normalize("NFC"))
    .split("\n")
    .map((line) => line.slice(0, 5000).split(/\t|\s{3,}/).map((piece) => cleanLine(piece, 5000)).join("   ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const letters = (text: string) => text.replace(/\s/g, "").length;

export async function prepareCv(bytes: Buffer): Promise<Ready> {
  const { result } = await readFile(bytes, { visibleOnly: true });
  if (!result) throw new AiError("file");
  const hidden = (result.hidden ?? 0) > 3;

  if (isScan(result)) {
    // Almost all of its words are hidden. The file can't be sent, because they'd go with it.
    if (hidden) throw new AiError("empty");
    if (result.type === "pdf") {
      if (result.pages > SCAN_PAGES) throw new AiError("long");
      return { cv: { type: "application/pdf", base64: bytes.toString("base64") }, words: null, notes: [] };
    }
    return { cv: { type: "image/jpeg", base64: (await pictureOf(bytes)).toString("base64") }, words: null, notes: [] };
  }

  const words = cleanText(result.text);
  // A long certificate section isn't worth paying for, and the details are at the start.
  const first = [...words].slice(0, MOST_LETTERS).join("");
  const forAi = takeOutWordsForAi(first);
  const text = takeOutPrivate(forAi.text).replace(/\n{3,}/g, "\n\n").trim();
  if (letters(text) < 20) throw new AiError("empty");
  const notes: Note[] = [];
  if (hidden) notes.push("hidden-text");
  if (forAi.found) notes.push("for-ai");
  if (first.length < words.length) notes.push("long");
  return { cv: { text }, words: text, notes };
}

/** Turned the right way up, not too big, and without what the camera wrote into it. */
async function pictureOf(bytes: Buffer): Promise<Buffer> {
  const kind = kindOf(bytes.subarray(0, HEAD_BYTES));
  if (kind !== "jpeg" && kind !== "png") throw new AiError("file");
  try {
    return await sharp(bytes, { limitInputPixels: READING.pixels, pages: 1 })
      .rotate()
      .resize({ width: PICTURE_SIDE, height: PICTURE_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: 85 })
      .timeout({ seconds: 20 })
      .toBuffer();
  } catch {
    throw new AiError("file");
  }
}
