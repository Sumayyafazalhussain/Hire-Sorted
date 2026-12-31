// Sender names, subjects and file names are written by strangers. They are
// always shown as plain text, and this takes out the characters that could
// make them look like something else.

/**
 * Characters that turn text around. "CV<202E>fdp.exe" would show as
 * "CVexe.pdf". Urdu and Arabic don't need them: those letters already run
 * from right to left by themselves.
 */
const TURNS_TEXT_AROUND = /[\u202A-\u202E\u2066-\u2069\u206A-\u206F]/g;

/**
 * Characters nobody can see, which can hide or split words: spaces with no
 * width, soft hyphens, fillers and hidden "tag" letters. The joiners that
 * Urdu, Persian and emoji need (U+200C and U+200D), and the small direction
 * marks Arabic writing uses (U+200E, U+200F and U+061C), aren't in this list.
 */
const HIDDEN = /[\u00AD\u115F\u1160\u17B4\u17B5\u180E\u200B\u2060-\u2065\u3164\uFEFF\uFFA0\uFFF0-\uFFFB\u{E0000}-\u{E0FFF}]/gu;

/** Control characters. Tabs and line breaks become a space. */
const BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;

/**
 * Makes one line of a stranger's text safe to show and store. `max` counts
 * characters the way the database does: an emoji is one, not two.
 */
export function cleanLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value
    // Never spend time on something absurdly long.
    .slice(0, max * 8)
    // Half of an emoji can't be stored.
    .toWellFormed()
    .replace(BREAKS, " ")
    .replace(CONTROL, "")
    .replace(TURNS_TEXT_AROUND, "")
    .replace(HIDDEN, "")
    .replace(/ {2,}/g, " ")
    .trim();
  const letters = [...text];
  return letters.length <= max ? text : `${letters.slice(0, max - 1).join("").trimEnd()}…`;
}

/** A file name, cut in the middle if it's too long so its ending still shows. */
export function cleanFileName(value: unknown, max = 200): string {
  const text = cleanLine(value, 2000);
  const letters = [...text];
  if (letters.length <= max) return text;
  const end = letters.slice(-12).join("");
  return `${letters.slice(0, max - 13).join("")}…${end}`;
}

/** The same letters written two ways, such as Arabic and Urdu yeh. */
const SAME_LETTER: Record<string, string> = { "\u064A": "\u06CC", "\u0649": "\u06CC", "\u0643": "\u06A9" };

/**
 * Text as plain words in small letters with one space between them, to look
 * for a job title in. "Full-Stack_Developer.pdf" becomes "fullstack developer pdf".
 */
export function asWords(value: string): string {
  return value
    // An accent on a Latin letter goes: "résumé" is found as "resume". Marks
    // on Urdu and Arabic letters stay.
    .normalize("NFKD")
    .replace(/([a-z])\p{M}+/giu, "$1")
    .normalize("NFC")
    // Words stuck together in file names: "AliHassanCV" is three words.
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/[\u200C-\u200F\u061C]/g, "")
    .toLowerCase()
    .replace(/[\u064A\u0649\u0643]/g, (letter) => SAME_LETTER[letter])
    .replace(/[^\p{L}\p{N}\p{M}+#]+/gu, " ")
    .trim()
    .replace(/\bfull stack\b/g, "fullstack")
    .replace(/\bfront end\b/g, "frontend")
    .replace(/\bback end\b/g, "backend");
}
