// Takes details out of a CV that HireSorted never uses, before its text goes
// to an AI company: ID card (CNIC) numbers, dates of birth, and lines such as
// father's name, religion, gender, age and marital status.
//
// This only works on text. Nothing can be taken out of a scan or a photo
// first, so the answer is cleaned with the same rules before it's saved.

/** 35202-1234567-1, with or without the lines. Not a phone number that starts with a +. */
const CNIC = /(?<![\d+])\d{5}\s?[-–—]?\s?\d{7}\s?[-–—]?\s?\d(?!\d)/g;
/** The ID cards from before 2000. */
const OLD_NIC = /(?<!\d)\d{3}-\d{2}-\d{6}(?!\d)/g;

const S = "(?:['’`]?s)?";
/** These words are enough by themselves. */
const CLEAR_LABEL = [
  "date\\s+of\\s+birth",
  "d\\.?\\s?o\\.?\\s?b\\b\\.?",
  "birth\\s?-?date",
  "birthday",
  `(?:father|husband|guardian|mother)${S}(?:\\s*(?:/|or)\\s*(?:father|husband|guardian)${S})?\\s*name`,
  "[sdw]\\s?/\\s?o\\b\\.?",
  "(?:son|daughter|wife)\\s+of\\b",
  "marital\\s+status",
  "civil\\s+status",
  "(?:c\\.?n\\.?i\\.?c|national\\s+id(?:entity)?(?:\\s+card)?|id(?:entity)?\\s+card)\\b\\.?(?:\\s*(?:no|number|#)\\b\\.?)?",
  "تاریخ\\s?پیدائش",
  "والد\\s?کا\\s?نام",
  "شناختی\\s?کارڈ(?:\\s?نمبر)?",
  "ازدواجی\\s?حیثیت",
].join("|");
/** These also mean other things, so a sign has to follow: "Age: 24". */
const LABEL_WITH_SIGN = ["age", "sex", "gender", "religion", "sect", `father${S}`, `husband${S}`, "born(?:\\s+on)?", "nic(?:\\s*(?:no|number|#)\\.?)?", "مذہب", "جنس", "عمر"].join("|");

const SIGN = "\\s*[:=\\-–—]\\s*";
/** Up to a bar, a dot, a tab, a wide gap, or the next "Word:". */
const VALUE = "[^|•·;\\t\\n]*?(?=\\s*(?:[|•·;\\t\\n]|$)|\\s{3,}|,?\\s+\\p{Lu}[\\p{L}'’ ]{1,28}:)";
const BEFORE = "(?<![\\p{L}\\d])";

const LABELLED = new RegExp(`${BEFORE}(?:(?:${CLEAR_LABEL})(?:${SIGN}|\\s+|$)|(?:${LABEL_WITH_SIGN})${SIGN})${VALUE}`, "giu");
/** A label alone on its line. Its value is on the next one. */
const LABEL_ALONE = new RegExp(`^\\W*(?:${CLEAR_LABEL}|${LABEL_WITH_SIGN})\\s*[:=\\-–—]?\\s*$`, "iu");

const AGE = /\b\d{2}\s*(?:years?|yrs?)\s+old\b|\bage\s+\d{2}\b/gi;
const BORN = /\bborn\b[^|•\n]{0,40}\b(?:19|20)\d\d\b/gi;
/** Words that say one of these things without a label. */
const VALUE_ALONE = /^\W*(?:male|female|married|unmarried|single|divorced|widow(?:ed|er)?|islam|muslim|christian(?:ity)?|hindu(?:ism)?|sikh(?:ism)?)\W*$/i;
const DATE = /\b(?:19|20)\d\d\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/;

/** Whether this line can be what the label above it was about. */
function isValue(line: string): boolean {
  const text = line.replace(/^[\s:=\-–—]+/, "").trim();
  if (!text || text.length > 40 || text.includes(":") || text.includes("@")) return false;
  if (VALUE_ALONE.test(text) || DATE.test(text) || /^\d{2}(?:\s*(?:years?|yrs?))?$/i.test(text)) return true;
  // A father's name: a few words with capital letters.
  return /^(?:\p{Lu}[\p{L}.'’-]*\s*){1,5}$/u.test(text);
}

export function takeOutPrivate(text: string): string {
  const lines = text.replace(CNIC, "").replace(OLD_NIC, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    // An endless line has no place in a CV, and would make the search slow.
    const line = lines[i].slice(0, 2000);
    if (LABEL_ALONE.test(line) && line.trim()) {
      lines[i] = "";
      const next = lines.findIndex((other, n) => n > i && n <= i + 2 && other.trim() !== "");
      if (next > 0 && isValue(lines[next])) lines[next] = "";
      continue;
    }
    lines[i] = VALUE_ALONE.test(line) ? "" : line.replace(LABELLED, "").replace(BORN, "").replace(AGE, "");
  }
  return lines.join("\n");
}

/** True when a short text from the AI holds something that may not be saved. */
export const holdsPrivate = (text: string) => takeOutPrivate(text) !== text;
