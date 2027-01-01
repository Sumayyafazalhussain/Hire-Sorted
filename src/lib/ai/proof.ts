// Checks the line an AI gives as proof. It must really be in the CV. What's
// shown is then the CV's own line, not the AI's copy of it.

const plain = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, "");
/** Letters, numbers, and the signs that make a skill another one: C, C++ and C#. */
const TOKEN = /[\p{L}\p{N}\p{M}]+(?:\+\+|#)?/gu;

type Token = { word: string; from: number; to: number };
const tokensOf = (text: string): Token[] => {
  const found: Token[] = [];
  for (const match of text.matchAll(TOKEN)) found.push({ word: plain(match[0]), from: match.index, to: match.index + match[0].length });
  return found.filter((token) => token.word);
};

type Place = { from: number; to: number };

/** Every place where the words of `proof` stand in the CV, one after the other. */
function placesOf(words: string, proof: string): Place[] {
  const said = tokensOf(proof);
  const all = tokensOf(words);
  if (said.length === 0) return [];
  const places: Place[] = [];
  for (let i = 0; i + said.length <= all.length; i++) {
    if (said.every((token, n) => token.word === all[i + n].word)) places.push({ from: all[i].from, to: all[i + said.length - 1].to });
  }
  if (places.length > 0) return places;
  // A PDF can break a word in two, or put two together: "data-\nbase", "Node. js".
  const wanted = said.map((token) => token.word).join("");
  if (wanted.length < 12) return [];
  const joined = all.map((token) => token.word).join("");
  const at = joined.indexOf(wanted);
  if (at < 0) return [];
  let count = 0;
  let from = -1;
  for (const token of all) {
    if (from < 0 && count + token.word.length > at) from = token.from;
    count += token.word.length;
    if (count >= at + wanted.length) return [{ from, to: token.to }];
  }
  return [];
}

/** "...", or quotes around it, aren't a part of the line. */
const trimmed = (proof: string) => proof.replace(/^[\s"“”'‘’….•*\-–—]+|[\s"“”'‘’….]+$/g, "");

const MOST_SHOWN = 400;

export type Proof = {
  /** The CV's own words. */
  line: string;
  /** Only named in a list of skills or courses, not used in a job or a project. */
  inList: boolean;
};

/** Null when the proof isn't in the CV. */
export function findProof(words: string, proof: string): Proof | null {
  const found = placesOf(words, trimmed(proof)).slice(0, 50).map((place) => lineAt(words, place));
  // The same words can stand in a list and under a job. The job proves more.
  return found.find((one) => !one.inList) ?? found[0] ?? null;
}

/** The whole line, or all the lines it runs over. */
function lineAt(words: string, place: Place): Proof {
  const start = words.lastIndexOf("\n", place.from - 1) + 1;
  const end = words.indexOf("\n", place.to);
  let [from, to] = [start, end < 0 ? words.length : end];
  if (to - from > MOST_SHOWN) [from, to] = [place.from, Math.min(place.to, place.from + MOST_SHOWN)];
  const line = words.slice(from, to).replace(/\s+/g, " ").replace(/^[\s•·▪●○◦*\-–—|,;:]+|[\s|,;]+$/g, "");
  return { line, inList: isUnderList(words, start) && looksLikeAList(line) };
}

const LIST_HEADING =
  /^(?:(?:key|core|main|technical|tech|professional|computer|it|software|hard|other|my|relevant|programming|additional|areas? of)\s+)*(?:skills?|skill ?set|tech(?:nical)?(?: ?stack)?|technologies|tools|tools? (?:and|&) technologies|languages?|frameworks?|competenc(?:y|ies)|expertise|proficienc(?:y|ies)|courses?|certificat(?:es?|ions?)|training|trainings|online courses|interests?)(?:\s*(?:and|&|,|\/)\s*(?:[\p{L}]+\s?){1,3})?$/iu;
const WORK_HEADING =
  /^(?:(?:work|professional|employment|career|relevant|job|internship|freelance|personal|academic|selected|key|recent|final year|side|open source|university)\s+)*(?:experiences?|history|employment|internships?|projects?|work|portfolio|volunteering|education|qualifications?|profile|summary|about(?: me)?|objective|references?|achievements?|awards?)(?:\s*(?:and|&|,|\/)\s*(?:[\p{L}]+\s?){1,3})?$/iu;
/** "Skills: React, Node.js" on one line. */
const LIST_LABEL = /^\W*(?:[\p{L}/&-]+\s){0,3}(?:skills?|technologies|tools|stack|languages?|frameworks?|libraries|databases?|front-?end|back-?end|courses?)\s*[:\-–—]/iu;

function isUnderList(words: string, lineStart: number): boolean {
  const end = words.indexOf("\n", lineStart);
  const own = words.slice(lineStart, end < 0 ? undefined : end);
  // "Tech stack: React" under a job or a project belongs to that project.
  const above = words.slice(0, lineStart).split("\n");
  for (let i = above.length - 1; i >= 0; i--) {
    const heading = above[i].replace(/[^\p{L}\s&/,]/gu, " ").replace(/\s+/g, " ").trim();
    if (!heading || heading.length > 45) continue;
    if (WORK_HEADING.test(heading)) return false;
    if (LIST_HEADING.test(heading)) return true;
  }
  return LIST_LABEL.test(own);
}

/** Short names side by side, without a sentence. A job's line can stand under "Skills" when a CV has two columns. */
function looksLikeAList(line: string): boolean {
  const names = line.replace(LIST_LABEL, "").split(/[,;|•·/]|\s{2,}|\s[-–—]\s/).map((one) => one.trim()).filter(Boolean);
  if (names.length === 0) return true;
  const longest = Math.max(...names.map((one) => one.split(/\s+/).length));
  return names.length === 1 ? longest <= 4 : longest <= 5 && names.reduce((sum, one) => sum + one.split(/\s+/).length, 0) / names.length <= 3;
}
