import { asWords } from "@/lib/mail/clean-text";
import { isOurs, isRobotOrJobBoard, type OurAddresses } from "./addresses";
import { nameWords, namesMatch } from "./names";
import { looksLikeACv, nameFromAddress, nameInFileName, readOwner, type Looks, type Owner } from "./owner";

// Decides whose files these are. One email can hold a CV with a cover letter,
// certificates and a photo: they all go to one person. Only another real CV,
// with its own address and another name, makes a second person.

/** One file that was read. */
export type SortFile = { name: string; type: "pdf" | "word" | "image"; text: string };
/** Who sent it. Null for an upload. */
export type Sender = { name: string; email: string; /** The email passes on someone else's. */ forwarded: boolean } | null;

export type FoundPerson<F> = {
  name: string;
  email: string | null;
  phone: string | null;
  /** Read from the CV, or guessed from the email or the file's name. */
  detailsFrom: "cv" | "email" | "file";
  /** The first one is the CV. */
  files: F[];
};

export const NO_NAME = "Name not found";

/** A scan or a photo has no words of its own yet. A few may come from a stamp or a page number. */
export const isScan = (file: Pick<SortFile, "type" | "text">) =>
  file.type === "image" || (file.type === "pdf" && file.text.replace(/\s/g, "").length < 40);

/** The sender's address may be used for the candidate: it isn't a job board's, a robot's, our own or someone passing CVs on. */
export function senderCanBeUsed(sender: Sender, ours: OurAddresses): sender is NonNullable<Sender> {
  return Boolean(sender?.email.includes("@")) && !sender!.forwarded && !isRobotOrJobBoard(sender!.email) && !isOurs(sender!.email, ours);
}

/** "Ali Hassan" and hassan.ali92@example.com, whatever name the sender uses. */
function senderIs(name: string, sender: NonNullable<Sender>): boolean {
  if (namesMatch(name, sender.name) || namesMatch(name, nameFromAddress(sender.email))) return true;
  const words = nameWords(name).filter((w) => w.length > 2 && w !== "muhammad");
  const address = sender.email.slice(0, sender.email.lastIndexOf("@")).toLowerCase();
  return words.length >= 2 ? words.filter((w) => address.includes(w)).length >= 2 : words.length === 1 && address.includes(words[0]);
}

type Read<F> = { file: F; scan: boolean; looks: Looks; owner: Owner };

/** How likely this is to be the CV among several files. */
function rank({ file, scan, looks }: Pick<Read<SortFile>, "file" | "scan" | "looks">): number {
  if (looks.isCv && !scan) return 100 + looks.score;
  if (looks.namedExtra) return file.type === "image" ? 0 : 5;
  // Without words to go by, a scanned document comes before a letter, and a letter before a photo.
  if (scan) return file.type === "image" ? 10 + looks.score : 30 + looks.score;
  return 20 + looks.score;
}

/**
 * `lost` are files of the same email that couldn't be read. When the CV is
 * among them, the rest doesn't make a person: then this gives back nobody.
 */
export function sortFiles<F extends SortFile>(files: F[], sender: Sender, ours: OurAddresses, lost: { name: string }[] = []): FoundPerson<F>[] {
  if (files.length === 0) return [];
  const notTheirs = (address: string) => isRobotOrJobBoard(address) || isOurs(address, ours);
  const usable = senderCanBeUsed(sender, ours) ? sender : null;
  const read: Read<F>[] = files.map((file) => ({
    file,
    scan: isScan(file),
    looks: looksLikeACv(file.text, file.name),
    owner: readOwner(file.text, { senderName: usable?.name, fileName: file.name }, notTheirs),
  }));
  const main = read.reduce((best, one) => (rank(one) > rank(best) ? one : best));

  const lostTheCv = lost.some(({ name }) => /\.(?:pdf|docx?)$/i.test(name) && !looksLikeACv("", name).namedExtra);
  if (lostTheCv && (main.looks.namedExtra || main.file.type === "image" || (!main.scan && !main.looks.isCv))) return [];

  const first = personOf(main, usable);
  const people = [first];
  const rest = read.filter((one) => one !== main);
  // Other people's CVs first, so their own extra files find them.
  const extras = rest.filter((one) => {
    const { name, email } = one.owner;
    if (one.scan || !one.looks.isCv || !name || !email) return true;
    if (people.some((p) => p.email === email || namesMatch(p.name, name))) return true;
    people.push(personOf(one, null));
    return false;
  });
  for (const one of extras) {
    const owner =
      people.length === 1
        ? first
        : (people.find((p) => one.owner.email !== null && p.email === one.owner.email) ??
          people.find((p) => one.owner.name !== null && namesMatch(p.name, one.owner.name)) ??
          people.find((p) => mentions(one.file, p.name)) ??
          first);
    owner.files.push(one.file);
  }
  return people;
}

/**
 * Which of one person's files the AI should read. From each email or upload
 * that's only the CV itself, never a cover letter, a certificate or a photo.
 * When someone has nothing that looks like a CV, it's the likeliest file.
 */
export function cvsToRead<F extends SortFile & { /** Files of one email belong together. */ email: string | null; /** Chosen before. */ chosen: boolean }>(files: F[]): Set<F> {
  const ranked = files.map((file) => {
    const looks = looksLikeACv(file.text, file.name);
    const one = { file, scan: isScan(file), looks };
    return { file, rank: rank(one), isLikely: (looks.isCv || one.scan) && !looks.namedExtra };
  });
  const mains = ranked.filter((one) => one.file.email === null || !ranked.some((other) => other.file.email === one.file.email && other.rank > one.rank));
  // Two files of one email that look just as much like the CV: the first one.
  const firsts = mains.filter((one, n) => one.file.email === null || mains.findIndex((other) => other.file.email === one.file.email) === n);
  const likely = firsts.filter((one) => one.isLikely);
  if (likely.length > 0 || files.some((file) => file.chosen)) return new Set(likely.map((one) => one.file));
  const best = firsts.toSorted((a, b) => b.rank - a.rank)[0];
  return new Set(best ? [best.file] : []);
}

/** Whether a certificate or a photo names this person, in its own name or its words. */
function mentions(file: SortFile, name: string): boolean {
  const words = nameWords(name).filter((w) => w.length > 2);
  if (words.length === 0 || name === NO_NAME) return false;
  const all = ` ${nameWords(`${file.name.replace(/\.\w+$/, "")} ${file.text.slice(0, 5000)}`).join(" ")} `;
  return words.filter((w) => all.includes(` ${w} `)).length >= Math.min(2, words.length);
}

function personOf<F extends SortFile>({ file, scan, owner }: Read<F>, sender: Sender): FoundPerson<F> {
  const inFileName = nameInFileName(file.name);
  if (scan) {
    // The file's own name can say it's someone else's: "Ali_Hassan_CV.jpg".
    const theirs = sender && !(inFileName.includes(" ") && !senderIs(inFileName, sender)) ? sender : null;
    if (theirs) {
      return { name: theirs.name || nameFromAddress(theirs.email) || inFileName || NO_NAME, email: theirs.email.toLowerCase(), phone: null, detailsFrom: "email", files: [file] };
    }
    return { name: inFileName || NO_NAME, email: null, phone: null, detailsFrom: "file", files: [file] };
  }
  const name = owner.name ?? inFileName;
  // Without an address in the CV, the sender's is used when it's clearly the same person.
  const theirs = !owner.email && sender && (name ? senderIs(name, sender) : true) ? sender : null;
  const known = Boolean(owner.name || owner.email || owner.phone);
  return {
    name: name || theirs?.name || nameFromAddress(owner.email ?? theirs?.email ?? "") || NO_NAME,
    email: owner.email ?? theirs?.email.toLowerCase() ?? null,
    phone: owner.phone,
    detailsFrom: known ? "cv" : theirs ? "email" : "file",
    files: [file],
  };
}

// ---------------------------------------------------------------------------
// Someone we already have?
// ---------------------------------------------------------------------------

/** People with the same address, phone or file, from the database. */
export type Known = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  details_from: "cv" | "email" | "file";
  same_file: boolean;
};
export type Duplicate = { id: string; reason: "email" | "phone" | "file" };
export type Match = {
  /** The person this is. Null makes a new one. */
  joins: string | null;
  /** The new person has the same address as someone with another name. */
  sharesEmail: boolean;
  /** People who may be the same. HR decides, in step 7. */
  duplicates: Duplicate[];
};

const digits = (phone: string | null) => phone?.replace(/\D/g, "").slice(-10) ?? "";

/** One address is one person, unless the names clearly differ. A name alone never joins anyone. */
export function matchPerson(person: Pick<FoundPerson<unknown>, "name" | "email" | "phone" | "detailsFrom">, known: Known[]): Match {
  const same = (k: Known) => namesMatch(person.name, k.full_name);
  const sameEmail = known.filter((k) => person.email !== null && k.email?.toLowerCase() === person.email.toLowerCase());
  const joined =
    sameEmail.find(same) ??
    // A name guessed from the email isn't a clear difference.
    sameEmail.find((k) => k.details_from !== "cv" || person.detailsFrom !== "cv") ??
    // The very same file, when nothing about the address speaks against it.
    known.find((k) => k.same_file && (same(k) || person.name === NO_NAME) && (person.email === null || k.email === null));
  if (joined) return { joins: joined.id, sharesEmail: false, duplicates: [] };

  const duplicates: Duplicate[] = [];
  for (const k of known) {
    if (sameEmail.includes(k)) duplicates.push({ id: k.id, reason: "email" });
    else if (digits(person.phone).length >= 8 && digits(person.phone) === digits(k.phone) && same(k)) duplicates.push({ id: k.id, reason: "phone" });
    else if (k.same_file) duplicates.push({ id: k.id, reason: "file" });
  }
  return { joins: null, sharesEmail: sameEmail.length > 0, duplicates };
}

/** "Fwd:" in the subject, or the lines mail programs write above a passed-on email. */
export function looksForwarded(subject: string, text: string): boolean {
  if (/^\s*(?:re\s*:\s*)*(?:fwd?|fw|wg|tr|i)\s*(?:\[\d+\])?\s*:/i.test(subject)) return true;
  if (/-{2,}\s*(?:forwarded|original) message\s*-{2,}|begin forwarded message\s*:/i.test(text)) return true;
  // Outlook writes these four lines without a title.
  return /(?:^|\n)[\s>*]*from\s*:[^\n]{3,200}\n+[\s>*]*(?:sent|date)\s*:[^\n]{3,100}\n+(?:[\s>*]*(?:to|cc)\s*:[^\n]*\n+)*[\s>*]*subject\s*:/i.test(text) && asWords(text).length > 0;
}
