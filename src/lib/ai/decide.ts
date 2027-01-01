import { nameWords, namesMatch } from "@/lib/cv/names";
import { neat, type Owner } from "@/lib/cv/owner";
import type { CvDetails } from "./form";

// Decides which name, email address and phone number to show. What the AI
// says is only used when it really is in the CV, and when our own reader
// didn't find something else there. Otherwise the old detail stays and HR
// sees "Check this".

export type Shown = { full_name: string; email: string | null; phone: string | null; details_from: "cv" | "email" | "file" };
export type ToCheck = "name" | "email" | "phone";

const bare = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const numbers = (phone: string) => phone.replace(/\D/g, "").slice(-10);

/** The words of the name stand in the CV, one after the other. */
function nameIsIn(name: string, words: string): boolean {
  const own = nameWords(name);
  if (own.length === 0) return false;
  if (` ${nameWords(words).join(" ")} `.includes(` ${own.join(" ")} `)) return true;
  // "A H M E D  R A Z A"
  const all = bare(name);
  return own.length > 1 && all.length >= 7 && bare(words).includes(all);
}

function emailIsIn(email: string, words: string): boolean {
  // Some PDFs put a space beside the @.
  const text = words.toLowerCase().replace(/ ?@ ?/g, "@");
  for (let at = text.indexOf(email); at >= 0; at = text.indexOf(email, at + 1)) {
    // "ali@example.com" isn't in "wali@example.com".
    if (!/[a-z0-9_%+-]/.test(text[at - 1] ?? " ") && !/^(?:[a-z0-9-]|\.[a-z0-9])/.test(text.slice(at + email.length))) return true;
  }
  return false;
}

function phoneIsIn(phone: string, words: string): boolean {
  // The same digits with spaces, lines or brackets in other places.
  const same = new RegExp(`${[...numbers(phone)].join("[ ().–-]{0,3}")}(?!\\d)`);
  return same.test(words);
}

/** The first line of the CV, or the email address, says so too. */
function nameFits(name: string, words: string, email: string | null): boolean {
  const own = nameWords(name);
  const first = nameWords(words.trimStart().split("\n", 1)[0]);
  const address = bare(email?.split("@")[0] ?? "");
  return own.every((word) => first.includes(word)) || own.some((word) => word.length >= 4 && address.includes(word));
}

/**
 * `words` is what anyone can see in the CV, or null for a scan. `found` is
 * what our own reader found in it. `notTheirs` says which addresses can't be
 * the candidate's: the company's own, a job board's or a robot's.
 */
export function decide(
  answer: Pick<CvDetails, "name" | "email" | "phone">,
  old: Shown,
  words: string | null,
  found: Owner,
  notTheirs: (address: string) => boolean,
): Shown & { to_check: ToCheck[] } {
  const email = answer.email && !notTheirs(answer.email) ? answer.email : null;
  // There's nothing to compare a scan with. The screen always says to check it.
  if (words === null) {
    return {
      full_name: answer.name ? neat(answer.name) : old.full_name,
      email: email ?? old.email,
      phone: answer.phone ?? old.phone,
      details_from: answer.name ? "cv" : old.details_from,
      to_check: [],
    };
  }
  const to_check: ToCheck[] = [];
  /** The AI's when it holds, the old one otherwise. */
  const pick = (what: ToCheck, said: string | null, own: string | null, isIn: (said: string, words: string) => boolean, isSame: (a: string, b: string) => boolean) => {
    if (!said) return null;
    if (isIn(said, words) && (!own || isSame(said, own))) return said;
    to_check.push(what);
    return null;
  };
  // Our own reader only guesses a name, and sometimes takes a company for one.
  const address = found.email ?? email;
  const guessed = found.name && answer.name && nameFits(answer.name, words, address) && !nameFits(found.name, words, address);
  const name = pick("name", answer.name, guessed ? null : found.name, nameIsIn, namesMatch);
  return {
    full_name: name ? neat(name) : old.full_name,
    email: pick("email", email, found.email, emailIsIn, (a, b) => a === b) ?? old.email,
    phone: pick("phone", answer.phone, found.phone, phoneIsIn, (a, b) => numbers(a) === numbers(b)) ?? old.phone,
    details_from: name ? "cv" : old.details_from,
    to_check,
  };
}
