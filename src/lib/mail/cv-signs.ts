import type { FileType } from "@/lib/fake-data";
import { asWords, cleanFileName } from "./clean-text";
import { matchJob, namesARole, subjectNamesJob, type Match, type OpenJob } from "./match-job";

// Decides whether an email looks like a job application. A company inbox
// holds private mail too, so a file alone isn't enough: something in the
// subject, the file name or the text must say it's a CV or name an open job.

/** One part of an email, as the mail server lists it. */
export type EmailPart = {
  /** Where the part is in the email, such as "2" or "1.2". */
  part: string;
  type: string;
  name: string;
  /** Bytes as sent. */
  size: number;
  encoding: string;
  inline: boolean;
  /** Shown inside the email itself, such as a logo in a signature. */
  embedded: boolean;
};

export type CvFile = { name: string; type: FileType; size: number };

const EXTENSIONS: Record<string, FileType> = {
  pdf: "pdf",
  doc: "word",
  docx: "word",
  jpg: "image",
  jpeg: "image",
  png: "image",
  heic: "image",
  heif: "image",
  webp: "image",
  tif: "image",
  tiff: "image",
};
const TYPES: Record<string, FileType> = {
  "application/pdf": "pdf",
  "application/x-pdf": "pdf",
  "application/msword": "word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "word",
};

const KB = 1024;
const LOOKS_LIKE_A_LOGO = /(?:^|[^a-z])(?:logo|signature|banner|icon|footer|header|facebook|linkedin|instagram|twitter|whatsapp|youtube)(?:[^a-z]|$)|^image\d{1,3}\.\w+$|^outlook-/i;

/** The file, if it could be a CV: a PDF, a Word file or a picture that isn't a logo. */
export function couldBeCv(part: EmailPart): CvFile | null {
  const ending = /\.([a-z0-9]{2,5})\s*$/i.exec(part.name)?.[1]?.toLowerCase() ?? "";
  const byType = TYPES[part.type] ?? (part.type.startsWith("image/") ? "image" : undefined);
  const type = EXTENSIONS[ending] ?? (ending === "" || byType === "image" ? byType : undefined);
  if (!type) return null;
  // Email carries files as text, which is about a third bigger.
  const size = part.encoding === "base64" ? Math.round(part.size * 0.73) : part.size;
  if (type === "image") {
    if (part.type === "image/gif" || part.type === "image/svg+xml") return null;
    if (size < 30 * KB) return null;
    // A phone puts photos inside the email too, but those are big.
    if ((part.embedded || LOOKS_LIKE_A_LOGO.test(part.name)) && size < 150 * KB) return null;
  }
  const fallback = type === "pdf" ? "Attachment.pdf" : type === "word" ? "Attachment.docx" : "Image";
  return { name: cleanFileName(part.name) || fallback, type, size };
}

/** "Leave application" and the like are company matters, not job applications. */
const OTHER_APPLICATIONS =
  /\b(?:leave|loan|visa|passport|credit|web|mobile|software|licen[cs]e|tax|scholarship|membership|insurance|trademark|patent|planning|account|grant|refund|warranty) applications?\b|\bapplications? for (?:\S+ ){0,2}?(?:leave|loan|visa|passport|credit|licen[cs]e|refund|grant|membership|insurance)\b/g;
const asSigns = (value: string) => asWords(value).replace(OTHER_APPLICATIONS, " ");

/** In a subject or a file name, one clear word is enough. */
const SIGN_IN_NAME = new RegExp(
  "\\b(?:cvs?|resumes?|curriculum vitae|biodata|bio data|cover ?letter|applying|appl(?:y|ied) (?:for|to)|applications?|applicant|" +
    "vacanc(?:y|ies)|internship|careers?|hiring|candidate|interested in (?:working|joining|your)|" +
    "(?:looking for|need|seeking|for|any) (?:a )?(?:job|work)|job (?:opening|opportunity|request|inquiry|enquiry|seeker))\\b",
);
/** These have other meanings, such as "cash position", so they need the name of a role beside them. */
const SIGN_WITH_ROLE = /\b(?:job|position|role|post|opening)\b/;
/** A name stuck to the letters: "alihassancv.pdf". */
const CV_AT_THE_END = /\p{L}{3,}cv(?: \d+)?(?: (?:pdf|docx?|jpe?g|png))?$/u;
/** In the text it has to be clearer, because "resume" has another meaning. */
const SIGN_IN_TEXT = new RegExp(
  "\\b(?:cvs?|curriculum vitae|biodata|bio data|cover letter|" +
    "(?:my|his|her|their|the|a|updated|latest|attached|enclosed|find|see|please) (?:\\S+ )?resume|resume (?:is |are )?(?:attached|enclosed|below)|" +
    "applying (?:for|to)|(?:applied|application|to apply) for|(?:like|want|wish|writing) to apply|job application|my application|" +
    "consider me for|interested in (?:the|your|this|a) (?:\\S+ ){0,4}(?:position|role|job|vacancy|post))\\b",
);
/** Company papers. With one of these in its name, a file needs its own sign, not one in the text. */
const PAPERWORK = new RegExp(
  "\\b(?:invoices?|receipts?|statement|payslips?|salary slip|payroll|quotation|quote|purchase order|po|contracts?|" +
    "agreement|nda|bills?|tax|challan|ticket|itinerary|minutes|policy|proposal|brochure|catalogue|catalog|price list|delivery note|report|leave)\\b",
);
const NAMED_AS_CV = /\b(?:cvs?|resumes?|curriculum vitae|biodata)\b/;

const LINK_HOSTS = [
  "drive.google.com",
  "docs.google.com",
  "dropbox.com",
  "www.dropbox.com",
  "dl.dropboxusercontent.com",
  "1drv.ms",
  "onedrive.live.com",
];

/** Whether the text links to a file on Google Drive, Dropbox or OneDrive. The link is never opened or stored. */
export function linksToAFile(text: string): boolean {
  for (const [found] of text.matchAll(/https?:\/\/[^\s<>"'()[\]]{4,2000}/gi)) {
    try {
      const host = new URL(found).hostname.toLowerCase();
      if (LINK_HOSTS.includes(host) || host.endsWith(".sharepoint.com")) return true;
    } catch {
      // Not a real address.
    }
  }
  return false;
}

export type Decision = Match & {
  /** Looks like a job application, so it's saved. */
  keep: boolean;
  files: CvFile[];
  problem: "link" | null;
  /** Has a PDF or Word file. If it isn't kept, it counts as skipped. */
  hasDocument: boolean;
};

/** True when the subject and file names already settle everything, so the text needn't be read. */
export function clearWithoutText(subject: string, parts: EmailPart[], jobs: OpenJob[]): boolean {
  const { keep, files, match, matchedIn } = decide({ subject, parts, text: "" }, jobs);
  return keep && files.length > 0 && match === "strong" && matchedIn !== "text";
}

export function decide(email: { subject: string; parts: EmailPart[]; text: string }, jobs: OpenJob[]): Decision {
  const files = email.parts.map(couldBeCv).filter((file) => file !== null).slice(0, 20);
  const names = files.map((f) => f.name);
  const match = matchJob({ subject: email.subject, files: names, text: email.text }, jobs);
  const subject = asSigns(email.subject);
  const fileWords = names.map(asSigns);
  const all = [subject, ...fileWords];

  const jobInName = match.match === "strong" && match.matchedIn !== "text";
  const inName = all.some((w) => SIGN_IN_NAME.test(w) || (SIGN_WITH_ROLE.test(w) && namesARole(w))) || fileWords.some((w) => CV_AT_THE_END.test(w));
  const inText = SIGN_IN_TEXT.test(asSigns(email.text)) || (match.match === "strong" && match.matchedIn === "text");
  // "Contract for the new job" is still a contract. "Contract developer CV" is a CV.
  const paperwork =
    PAPERWORK.test(asWords(email.subject)) || (names.length > 0 && names.every((name) => PAPERWORK.test(asWords(name))));
  const clearName =
    jobInName ||
    all.some((w) => NAMED_AS_CV.test(w)) ||
    fileWords.some((w) => CV_AT_THE_END.test(w)) ||
    (/\b(?:applying|application|applicant|vacancy)\b/.test(subject) && namesARole(subject));
  const sign = paperwork ? clearName : inName || jobInName || inText;

  const link = files.length === 0 && linksToAFile(email.text);
  const keep = files.length > 0 || link ? sign : subjectNamesJob(email.subject, jobs);
  return {
    ...match,
    keep,
    files,
    problem: link ? "link" : null,
    hasDocument: files.some((f) => f.type !== "image"),
  };
}
