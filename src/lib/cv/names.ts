import { asWords } from "@/lib/mail/clean-text";

// Compares two names. It only says yes when they're clearly the same person's
// name. When in doubt it says no: two people kept apart can be merged later,
// but two people mixed up can't be told apart again.

const TITLES = new Set("mr mrs ms miss dr engr eng engineer prof professor sir madam hafiz hafiza haji alhaj".split(" "));
/** So common that sharing one says little: "Muhammad Ali" and "Muhammad Bilal". */
const COMMON = new Set(["muhammad", "syed", "syeda"]);
const MUHAMMAD = /^(?:m[uo]h[ae]?mm?[ae]d|mohd|muhd|md)$/;

export function nameWords(name: string): string[] {
  return asWords(name)
    .split(" ")
    .filter((word) => word && !TITLES.has(word) && !/^\d+$/.test(word))
    .map((word) => (MUHAMMAD.test(word) ? "muhammad" : word));
}

/** The sounds that stay when a name is spelled another way: Ahmed and Ahmad, Siddiqui and Siddiqi. */
const bones = (word: string) => word[0] + word.slice(1).replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");

/** At most one letter changed, added, left out or swapped. */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

const sameWord = (a: string, b: string) =>
  a === b || (a.length > 4 && b.length > 4 && bones(a) === bones(b) && oneLetterApart(a, b));
/** "M." for "Muhammad". */
const initialOf = (a: string, b: string) => (a.length === 1 || b.length === 1) && a[0] === b[0];

export function namesMatch(first: string, second: string): boolean {
  let [few, many] = [nameWords(first), nameWords(second)];
  if (few.length > many.length) [few, many] = [many, few];
  if (few.length === 0) return false;

  const left = [...many];
  let whole = 0;
  let initials = 0;
  let common = 0;
  // Whole words first, so an initial doesn't take a word another one needs.
  const rest = few.filter((word) => {
    const at = left.findIndex((other) => sameWord(word, other));
    if (at < 0) return true;
    if (COMMON.has(word)) common++;
    else whole++;
    left.splice(at, 1);
    return false;
  });
  for (const word of rest) {
    const at = left.findIndex((other) => initialOf(word, other));
    if (at < 0) continue;
    initials++;
    left.splice(at, 1);
  }
  // All of the shorter name is in the longer one: "Ahmed Raza" and "Ahmed Raza Qureshi".
  if (whole + initials + common === few.length) return whole > 0 || common === many.length;
  // Or two real words are the same. One shared family name isn't enough.
  return whole >= 2;
}
