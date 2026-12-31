import { asWords } from "./clean-text";

// Works out which open job an email is for. Strong: the job's code or title
// was found. Possible: a vague email, such as "Please find my CV". Neither:
// the email names some other role.

export type OpenJob = { id: string; code: string; title: string };
export type Match = {
  jobId: string | null;
  match: "strong" | "possible" | null;
  /** Where it was found. Empty when nothing was. */
  matchedIn: "subject" | "file" | "text" | null;
};
export type EmailWords = { subject: string; files: string[]; /** Empty when it wasn't read. */ text?: string };

/** Words that say what someone does. A title needs more than one of these to be recognised in part. */
const ROLES = new Set(
  (
    "accountant admin administrator advisor agent analyst architect assistant associate auditor barista buyer carpenter cashier chef " +
    "clerk coach consultant controller cook coordinator copywriter counsellor counselor dentist designer developer dev director dispatcher " +
    "doctor draftsman driver editor electrician engineer estimator executive foreman guard hostess housekeeper illustrator inspector " +
    "instructor intern internee internship interpreter investigator journalist lawyer lecturer librarian machinist manager mechanic " +
    "merchandiser midwife nurse officer operator packer painter paralegal pharmacist photographer physician pilot planner plumber " +
    "principal producer professor programmer psychologist receptionist recruiter representative researcher rider sailor salesman " +
    "salesperson saleswoman scientist secretary specialist storekeeper strategist supervisor surveyor tailor teacher technician " +
    "technologist tester therapist trainee trainer translator tutor typist videographer waiter waitress warehouseman welder writer"
  ).split(" "),
);

/** Words that say how senior or how general, not what the job is about. */
const GENERAL = new Set(
  "senior junior lead head chief principal assistant associate deputy trainee stack fullstack of and the for in at a an to with part full time remote onsite hybrid i ii iii".split(" "),
);

/** Titles of one word that also turn up in everyday mail. They need a word about applying beside them. */
const EVERYDAY = new Set("manager officer executive director assistant associate agent representative operator admin specialist coordinator planner principal producer".split(" "));

/** "Dear HR Manager" is who the email is to, not the job it's for. */
const GREETING =
  /\b(?:dear|respected|attn|attention|attention of|hello|hi) (?:the )?(?:\S+ ){0,2}?(?:hr|hiring|recruitment|recruiting|talent|human resources?)(?: (?:manager|team|officer|executive|department|head|lead))?\b/g;

/** A word about applying, in a subject or a file name. */
const APPLYING = /\b(?:appl(?:y|ying|ied|ication|icant)|job|vacancy|position|role|post|opening|cv|resume|biodata|hiring|interested)\b/;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const holds = (words: string, phrase: string) => phrase !== "" && ` ${words} `.includes(` ${phrase} `);

/**
 * Finds a code such as MERN-01, also written "MERN 01", "mern01" or "MERN_01".
 * A code with no letters, or shorter than 3, needs "job", "code" or "ref"
 * before it, so "Invoice 101" doesn't match the job with code 101.
 */
function codePattern(code: string): RegExp | null {
  const parts = code.normalize("NFKC").match(/\p{L}+|\p{N}+/gu);
  if (!parts) return null;
  const body = parts.map(escape).join("[\\s\\-_./#–]{0,3}");
  const weak = !/\p{L}/u.test(code) || parts.join("").length < 3;
  const before = weak ? "(?:job|code|ref|reference|position|vacancy)[\\s:#.\\-–]{0,3}(?:(?:id|no|code|number)[\\s:#.\\-–]{1,3})?" : "";
  return new RegExp(`(?<![\\p{L}\\p{N}])${before}${body}(?![\\p{L}\\p{N}])`, "iu");
}

type Prepared = OpenJob & { pattern: RegExp | null; words: string; list: string[]; about: string[]; roles: string[] };

function prepare(job: OpenJob): Prepared {
  const words = asWords(job.title);
  const list = words.split(" ").filter(Boolean);
  return {
    ...job,
    pattern: codePattern(job.code),
    words,
    list,
    about: list.filter((w) => !ROLES.has(w) && !GENERAL.has(w)),
    roles: list.filter((w) => ROLES.has(w)),
  };
}

/** "MERN developer" is close enough to "MERN Stack Developer": every telling word, and one more. */
function nearTitle(job: Prepared, words: string): boolean {
  if (job.about.length === 0 || job.list.length < 2) return false;
  if (!job.about.every((w) => holds(words, w))) return false;
  return job.list.filter((w) => !job.about.includes(w) && holds(words, w)).length > 0 || job.about.length > 1;
}

/** Shares something with the title, such as "marketing executive" for "Digital Marketing Executive". */
const partOfTitle = (job: Prepared, words: string) => job.about.some((w) => holds(words, w)) && job.roles.some((w) => holds(words, w));

/**
 * The whole title in a subject or a file name. One word such as "Sales" also
 * needs a word about applying: "Sales report" isn't for the job called Sales.
 */
function hasTitle(job: Prepared, words: string): boolean {
  if (!holds(words, job.words)) return false;
  if (job.list.length > 1 || words === job.words) return true;
  return (ROLES.has(job.words) && !EVERYDAY.has(job.words)) || APPLYING.test(words);
}

/**
 * In the text, the title only counts where someone says what they want: "for
 * the Accountant job". On its own it may be a past job, or the "Sales
 * Manager" under a supplier's name.
 */
function titleInText(job: Prepared, words: string): boolean {
  return (
    ["for", "for the", "for an", "for a", "for your", "for this", "the", "your"].some((w) => holds(words, `${w} ${job.words}`)) ||
    ["position", "role", "job", "vacancy", "post", "opening", "opportunity"].some((w) => holds(words, `${job.words} ${w}`))
  );
}

/** The one job in the list, or the one with the longest title. Two equal ones can't be told apart. */
function pick(found: Prepared[]): Prepared | "unclear" | null {
  if (found.length === 0) return null;
  const longest = Math.max(...found.map((j) => j.list.length));
  const best = found.filter((j) => j.list.length === longest);
  return best.length === 1 ? best[0] : "unclear";
}

export const namesARole = (words: string) => words.split(" ").some((w) => ROLES.has(w) || (w.length > 4 && w.endsWith("s") && ROLES.has(w.slice(0, -1))));

/** What someone says they are applying for, from the email's text. */
function askedFor(words: string): string[] {
  const phrases: string[] = [];
  for (const m of words.matchAll(/\bfor (?:the |a |an |your )?((?:\S+ ){0,5}?\S+) (?:position|role|job|vacancy|post|opening)\b/g)) phrases.push(m[1]);
  for (const m of words.matchAll(/\b(?:apply|applying|applied|application|cv|resume|consider me|interested) (?:for|as|in) (?:the |a |an |your )?((?:\S+ ){0,3}\S+)/g)) phrases.push(m[1]);
  return phrases;
}

export function matchJob(email: EmailWords, jobs: OpenJob[]): Match {
  const open = jobs.map(prepare);
  const rawFiles = email.files.join(" \n ");
  const rawText = email.text ?? "";
  const subject = asWords(email.subject);
  const files = asWords(rawFiles);
  const text = asWords(rawText).replace(GREETING, " ").replace(/ {2,}/g, " ");

  const steps: { place: "subject" | "file" | "text"; test: (job: Prepared) => boolean }[] = [
    { place: "subject", test: (j) => Boolean(j.pattern?.test(email.subject)) },
    { place: "file", test: (j) => Boolean(j.pattern?.test(rawFiles)) },
    { place: "subject", test: (j) => hasTitle(j, subject) },
    { place: "file", test: (j) => hasTitle(j, files) },
    { place: "subject", test: (j) => nearTitle(j, subject) },
    { place: "file", test: (j) => nearTitle(j, files) },
    { place: "text", test: (j) => Boolean(j.pattern?.test(rawText)) },
    { place: "text", test: (j) => titleInText(j, text) },
  ];
  for (const { place, test } of steps) {
    const found = pick(open.filter(test));
    // Two open jobs with the same title: HR has to say which.
    if (found === "unclear") return { jobId: null, match: "possible", matchedIn: place };
    if (found) return { jobId: found.id, match: "strong", matchedIn: place };
  }

  // Something like an open job's title. Better to show it than to hide it.
  if (open.some((j) => partOfTitle(j, subject) || partOfTitle(j, files))) return { jobId: null, match: "possible", matchedIn: null };

  // An everyday title such as "Manager", without a word about applying.
  if (open.some((j) => holds(subject, j.words) || holds(files, j.words))) return { jobId: null, match: "possible", matchedIn: null };

  // It names a role, but not one of the open jobs.
  if (namesARole(subject.replace(GREETING, " "))) return { jobId: null, match: null, matchedIn: "subject" };
  if (namesARole(files)) return { jobId: null, match: null, matchedIn: "file" };
  if (askedFor(text).some((phrase) => namesARole(phrase))) return { jobId: null, match: null, matchedIn: "text" };

  return { jobId: null, match: "possible", matchedIn: null };
}

/**
 * True when the subject itself names an open job by its code or its whole
 * title. That's enough to save an email with no file. A one-word title such
 * as "Manager" also needs a word about applying, or to be the whole subject.
 */
export function subjectNamesJob(subject: string, jobs: OpenJob[]): boolean {
  const words = asWords(subject);
  return jobs.map(prepare).some((job) => {
    if (job.pattern?.test(subject)) return true;
    if (!holds(words, job.words)) return false;
    if (job.list.length > 1 || words === job.words) return true;
    return APPLYING.test(words);
  });
}
