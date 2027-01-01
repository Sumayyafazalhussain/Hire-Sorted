import { asWords, cleanLine } from "@/lib/mail/clean-text";
import { nameWords, namesMatch } from "./names";

// Finds out whose CV it is, from its own words: the name, the email address
// and the phone number near the top. A referee's details are never used.
// There's no AI here. Step 6 reads the CV properly.

export type Owner = {
  /** Null when nothing in the CV looks like a name. */
  name: string | null;
  email: string | null;
  phone: string | null;
};

const MAX_LINES = 4000;
/** The part of a CV where people write their own details. */
const TOP_LINES = 16;

const REFERENCES = /^(?:professional |personal |academic |job |work |character )?(?:references?|referees?)(?: (?:details|contacts?|section|list|available.*|will be.*|(?:can|may|shall) be.*|upon.*|on request.*))?$/;
const HEADINGS =
  /^(?:(?:my|key|core|technical|professional|personal|relevant|career|academic|work|soft|additional|other|selected|major) ){0,2}(?:experiences?|employment|employment history|work history|history|education|qualifications?|skills?|projects?|objective|summary|profile|about me|about|certifications?|certificates?|courses|trainings?|languages?|interests|hobbies|achievements|awards|publications|internships?|volunteering|activities|details|information|contact|contacts?(?: (?:details|information|info))?|bio ?data|competenc(?:y|ies)|tools|technologies|portfolio|declaration|strengths)(?: (?:and|&) .{2,30})?$/;
/** Someone else, when their address stands beside one of these words. */
const REFEREE_WORDS = /\b(?:references?|referees?|reference by|referred by|recommend(?:ed|ation) by)\b/;
const OTHER_PERSON = /\b(?:supervisors?|supervised by|line manager|reporting to|reports? to|reported to|hod|head of|professor|prof|dr|ceo|director|principal|manager|employer|guardian|father|emergency)\b/;
const EMAIL_LABEL = /\b(?:e ?mails?|mail|contact|reach me|gmail)\b/;

type Line = { text: string; words: string; top: boolean; referee: boolean; heading: boolean };

function linesOf(text: string): Line[] {
  let filled = 0;
  let inReferences = false;
  return text
    .split(/\r?\n/)
    .slice(0, MAX_LINES)
    .map((raw) => {
      const line = raw.slice(0, 400).trim();
      const words = line.length <= 80 ? asWords(line) : "";
      if (line) filled++;
      if (REFERENCES.test(words)) inReferences = true;
      else if (HEADINGS.test(words)) inReferences = false;
      return { text: line, words, top: filled <= TOP_LINES, referee: inReferences, heading: HEADINGS.test(words) };
    });
}

type Found = { address: string; line: number };

/** Looks around each @, so a very long word can't make it slow. */
function addressesIn(lines: Line[]): Found[] {
  const found: Found[] = [];
  lines.forEach(({ text }, line) => {
    for (let at = text.indexOf("@"); at >= 0 && found.length < 200; at = text.indexOf("@", at + 1)) {
      // Some PDFs put a space beside the @.
      const before = /([a-z0-9][a-z0-9._%+-]{0,63}) ?$/i.exec(text.slice(Math.max(0, at - 66), at))?.[1];
      const after = /^ ?([a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,5}\.[a-z]{2,18})/i.exec(text.slice(at + 1, at + 200))?.[1];
      if (!before || !after) continue;
      // Words stuck to the end: "ali@example.comPhone".
      const domain = after.replace(/^(.*\.[a-z]{2,18}?)[A-Z][a-z].*$/, "$1");
      found.push({ address: `${before.replace(/^[._%+-]+/, "")}@${domain}`.toLowerCase(), line });
    }
  });
  return found;
}

/** The address belongs to a referee, a teacher or a boss. */
function isSomeoneElses({ line }: Found, lines: Line[]): boolean {
  const here = lines[line];
  if (here.referee) return true;
  // The lines just above say whose it is, but not past a new heading.
  let from = line;
  while (from > 0 && line - from < 3 && !lines[from].heading) from--;
  const near = lines.slice(from, line + 1).filter((l) => l.text).map((l) => asWords(l.text)).join(" \n ");
  if (REFEREE_WORDS.test(near)) return true;
  // At the top it may be the candidate's own job: "Sales Manager".
  return !here.top && OTHER_PERSON.test(near);
}

const PHONE = /(?:\+|\b00)?\(?\d(?:[\d()./ –-]{8,20})\d/g;

function phoneIn(lines: Line[]): string | null {
  for (const pass of ["top", "rest"] as const) {
    for (const [i, line] of lines.entries()) {
      if (line.referee || line.top !== (pass === "top")) continue;
      for (const [match] of line.text.matchAll(PHONE)) {
        const digits = match.replace(/\D/g, "");
        // Not an ID card (12345-1234567-1), and not a list of years.
        if (digits.length < 10 || digits.length > 15 || /\d{5}-\d{7}-\d/.test(match) || /^(?:(?:19|20)\d\d){2,}/.test(digits)) continue;
        if (pass === "rest" && isSomeoneElses({ address: "", line: i }, lines)) continue;
        return match.replace(/^[^+\d(]+|[^\d]+$/g, "").replace(/\s+/g, " ").slice(0, 50);
      }
    }
  }
  return null;
}

/** Words that are in job titles, headings and addresses, but not in names. */
const NOT_A_NAME = new Set(
  (
    "curriculum vitae cv resume biodata profile summary objective contact contacts details information personal professional about me page " +
    "address email mail phone mobile cell tel whatsapp linkedin github website portfolio dob date birth nationality gender cnic " +
    "developer engineer manager designer accountant analyst officer executive assistant intern internee trainee consultant specialist " +
    "coordinator administrator teacher lecturer nurse doctor technician supervisor representative architect programmer tester operator " +
    "director head lead senior junior associate freelance freelancer student graduate fresh software web mobile frontend backend fullstack " +
    "stack mern mean full front end back data science scientist computer sales marketing finance hr human resource resources customer " +
    "service services support graphic content writer digital media social business development project product quality assurance " +
    "experience education skills projects languages certifications references university college school institute academy department " +
    "bachelor master bachelors masters bs bsc msc mba bba phd of and the for in at with to a an is " +
    "pakistan lahore karachi islamabad rawalpindi faisalabad multan peshawar quetta sialkot gujranwala hyderabad punjab sindh street road house town " +
    "dear sir hiring team regards sincerely letter cover certificate certify application position job"
  ).split(" "),
);

const LOOKS_LIKE_WORDS = /^\p{L}[\p{L}\p{M}'’.\-\u200c\u200d]*$/u;

/** "A H M E D  R A Z A" becomes "AHMED RAZA". */
const closeUp = (line: string) => (/^(?:\p{L} ){3,}\p{L}(?: |$)|^(?:\p{L} )+ (?:\p{L} ?)+$/u.test(line) ? line.split(/ {2,}/).map((w) => w.replace(/ /g, "")).join(" ") : line);

/** "AHMED RAZA" becomes "Ahmed Raza". Names in small letters too. */
export function neat(name: string): string {
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

function asName(line: string, oneWordIsFine = false): string | null {
  const text = closeUp(line).replace(/^\W*(?:full )?name\s*[:\-–]\s*/i, "").replace(/[,|•·:;]+$/, "").trim();
  if (text.length < 2 || text.length > 60) return null;
  const words = text.split(/\s+/);
  if (words.length > 5 || (words.length < 2 && !oneWordIsFine)) return null;
  if (!words.every((w) => LOOKS_LIKE_WORDS.test(w))) return null;
  if (words.some((w) => NOT_A_NAME.has(asWords(w)))) return null;
  // Names start with a capital letter. Urdu and Arabic letters have none.
  if (words.filter((w) => /^\p{Ll}/u.test(w)).length > (words.length > 2 ? 1 : 0)) return null;
  return neat(text);
}

/** `hints` are names from outside the CV: the sender's, or the one in the file name. */
function nameIn(lines: Line[], hints: string[]): string | null {
  const top = lines.filter((l) => l.text && l.top);
  const labelled = top.find((l) => /^\W*(?:full |candidate )?name\s*[:\-–]/i.test(l.text));
  const fromLabel = labelled && asName(labelled.text.replace(/\s{3,}.*$/, ""), true);
  if (fromLabel) return fromLabel;

  // A line often holds more: "Sana Ahmed | Accountant | Lahore".
  const pieces = top.flatMap((l) => l.text.split(/\s*[|•·,\t]\s*|\s{3,}|\s[–-]\s/).slice(0, 6)).filter(Boolean);
  const names = pieces.map((piece) => asName(piece)).filter((name) => name !== null);
  const known = names.find((name) => hints.some((hint) => namesMatch(hint, name)));
  if (known) return known;
  if (names.length) return names[0];

  // "Ahmed Raza Qureshi MERN Stack Developer" on one line.
  for (const hint of hints) {
    const words = nameWords(hint);
    if (words.length >= 2 && top.slice(0, 5).some((l) => ` ${asWords(l.text)} `.includes(` ${words.join(" ")} `))) return neat(hint);
  }
  const single = top.slice(0, 2).map((l) => asName(l.text, true)).find((name) => name !== null);
  return single ?? null;
}

/** "ahmed.raza123" becomes "Ahmed Raza". */
export function nameFromAddress(address: string): string {
  const words = address
    .slice(0, Math.max(0, address.lastIndexOf("@")))
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length > 1 && !NOT_A_NAME.has(w.toLowerCase()));
  return neat(words.slice(0, 4).join(" ").toLowerCase());
}

/** Words in file names that aren't anyone's name. */
const FILE_WORDS = new Set("cv cvs resume resumes biodata curriculum vitae my new final latest updated update copy scan scanned img image photo picture pic doc document file pdf docx jpg jpeg png page whatsapp whats app at am pm screenshot camscanner untitled attachment download dsc pxl draft version original signed".split(" "));

/** "Sana_Ahmed_CV_final.pdf" is Sana Ahmed. "scan0012.pdf" is nobody. */
export function nameInFileName(fileName: string): string {
  const words = asWords(fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\d+/g, " "))
    .split(" ")
    .filter((w) => w.length > 1 && /^[\p{L}\p{M}]+$/u.test(w) && !FILE_WORDS.has(w) && !NOT_A_NAME.has(w))
    .map((w) => w.replace(/(\p{L}{3,})(?:cv|resume)$/u, "$1"));
  if (words.length === 0 || words.length > 5 || words.join("").length < 3) return "";
  return neat(words.slice(0, 4).join(" "));
}

export type Hints = { senderName?: string; fileName: string };

/**
 * `notTheirs` says which addresses can't be the candidate's: the company's
 * own, a job board's or a robot's.
 */
export function readOwner(text: string, hints: Hints, notTheirs: (address: string) => boolean): Owner {
  const lines = linesOf(text);
  const known = [hints.senderName ?? "", nameInFileName(hints.fileName)].filter((name) => nameWords(name).length > 0);
  const name = cleanLine(nameIn(lines, known) ?? "", 200) || null;

  const own = name ? nameWords(name).filter((w) => w.length > 2) : [];
  const hasName = (address: string) => own.some((word) => address.slice(0, address.lastIndexOf("@")).includes(word));
  const usable = addressesIn(lines).filter((f) => f.address.length <= 320 && !notTheirs(f.address) && !isSomeoneElses(f, lines));
  const atTop = usable.filter((f) => lines[f.line].top);
  // Lower down it needs a reason to believe it: a label, or their own name in it.
  const lower = usable.filter((f) => !lines[f.line].top);
  const labelled = (f: Found) => EMAIL_LABEL.test(asWords(lines[f.line].text.replace(f.address, " "))) || EMAIL_LABEL.test(lines[f.line - 1]?.words ?? "");
  const chosen = atTop.find((f) => hasName(f.address)) ?? atTop[0] ?? lower.find((f) => hasName(f.address)) ?? lower.find(labelled);
  return { name, email: chosen?.address ?? null, phone: phoneIn(lines) };
}

// ---------------------------------------------------------------------------
// Is it a CV, or something sent along with one?
// ---------------------------------------------------------------------------

const NAMED_CV = /\b(?:cvs?|resumes?|curriculum vitae|biodata|bio data)\b|\p{L}{3,}cv\b/u;
const NAMED_EXTRA =
  /\b(?:cover ?letter|covering letter|letter|certificates?|certs?|certification|transcripts?|degree|diploma|marksheets?|mark sheet|dmc|result card|matric|fsc|cnic|id card|passport|photo|picture|pic|experience letter|recommendation|portfolio|domicile|licen[cs]e|offer|salary ?slip|reference letter)\b/;
const LETTER = /\bdear (?:sir|madam|hr|hiring|mr|ms|mrs|team|recruit|concern)|\b(?:yours|your) (?:sincerely|faithfully|truly)\b|\bto whom it may concern\b|\bapplying for the (?:position|post|role)\b/;
const CERTIFICATE = /\b(?:this is to certify|is hereby|certificate of|has successfully|successfully completed|is awarded|in recognition of|statement of marks|detailed marks|transcript of)\b/;

export type Looks = {
  /** How much it looks like a CV. Above 1 it counts as one. */
  score: number;
  isCv: boolean;
  /** Its name says it's something else: a letter, a certificate, a photo. */
  namedExtra: boolean;
};

export function looksLikeACv(text: string, fileName: string): Looks {
  const file = asWords(fileName.replace(/\.[a-z0-9]{2,5}$/i, ""));
  const namedCv = NAMED_CV.test(file);
  const namedExtra = !namedCv && NAMED_EXTRA.test(file);
  const lines = linesOf(text);
  const headings = new Set(lines.filter((l) => l.words && l.words.split(" ").length <= 6 && (HEADINGS.test(l.words) || REFERENCES.test(l.words))).map((l) => l.words)).size;
  const words = asWords(text.slice(0, 20_000));
  const contact = lines.some((l) => l.top && (l.text.includes("@") || /\d{4,}[\s-]?\d{5,}/.test(l.text)));
  let score = Math.min(headings, 5) + (namedCv ? 2 : 0) + (contact ? 1 : 0);
  if (namedExtra) score -= 3;
  if (LETTER.test(words)) score -= 2;
  if (CERTIFICATE.test(words)) score -= 3;
  return { score, isCv: score >= 2, namedExtra };
}
