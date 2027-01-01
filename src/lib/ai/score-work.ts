import "server-only";

import { StoreError, type CvStore } from "@/lib/cv/cv-store";
import { ReaderDidNotStart } from "@/lib/cv/read-file";
import { canImport } from "@/lib/cv/scan";
import { checkOf } from "@/lib/requirements";
import { companies } from "./companies";
import { AiError, READ_MS } from "./company";
import { line } from "./form";
import { takeOutContact } from "./private-details";
import { findProof } from "./proof";
import type { AiKey } from "./reading-store";
import { isAboutAll, note, openCv, Wait } from "./reading-work";
import type { ReadingProblem } from "./readings";
import { askToCheck, checkScoring, type Said } from "./score-form";
import type { ClaimedScoring, Found, ScoreStore, Scoring } from "./score-store";
import type { ScoringAnswer } from "./scores";

// Checks the next few people of the scoring list with the company's own AI
// key, then stops. The page asks again until nothing is left. The database
// gives each person to one request only, so a double click or a second tab
// never pays twice.

/** After this, the database takes it that the request was cut off. The route stops before it. */
const WORK_SECONDS = 200;
/** Don't start with another person after this long. An answer can take 80 seconds. */
const ENOUGH_MS = 75_000;
/** Everything has to be over by then. */
const OVER_MS = 165_000;
/** Too little time to ask again. */
const SHORTEST_MS = 20_000;

type Work = { store: ScoreStore; files: CvStore; ticket: string; key: AiKey; started: number };

/** Left for the next request. */
class NoTime extends Error {}

/** Proof from a list, without anything better, is "partly" at most. */
const LISTED: readonly Said["place"][] = ["skills", "course"];

/**
 * What one answer comes to, or null when its proof isn't in the CV. `words`
 * is what was sent, or null for a scan: then there's nothing to compare with,
 * and the screen says to check it.
 */
export function judged(said: Said, words: string | null): Pick<Found, "result" | "evidence"> | null {
  if (said.result === "missing") return { result: "missing", evidence: null };
  if (!said.proof) return null;
  const proof = words === null ? { line: said.proof, inList: false } : findProof(words, said.proof);
  if (!proof?.line) return null;
  const onlyListed = proof.inList || LISTED.includes(said.place);
  return { result: said.result === "met" && onlyListed ? "partly" : said.result, evidence: line(proof.line, 1000) || null };
}

/** What's saved for one person, and why everyone has to wait, if they do. */
async function check(work: Work, item: ClaimedScoring): Promise<{ result: Scoring; wait: Wait | null }> {
  const { provider, key } = work.key;
  const open = item.requirements.filter(({ id, label }) => checkOf(label) === "cv" && !item.have.includes(id));
  const jobs = item.compared ? null : item.work;
  const result: Scoring = {
    reading: item.reading,
    title: item.title,
    seen: item.requirements.map(({ id }) => id),
    results: [],
    // Without any job in the CV there's nothing to compare.
    relevant_work: jobs?.length === 0 ? [] : null,
    from_scan: false,
    provider: null,
    model: null,
  };

  const ready = await openCv(work.files, item.file);
  result.from_scan = ready.words === null;
  const askJobs = jobs && jobs.length > 0 ? jobs : null;
  // Only something that isn't for the AI was added.
  if (open.length === 0 && !askJobs) return { result, wait: null };

  const words = ready.words === null ? null : takeOutContact(ready.words, item.person);
  const cv = words === null ? ready.cv : { text: words };
  if (Date.now() - work.started > ENOUGH_MS) throw new NoTime();

  const skills = item.requirements.map(({ label }) => label).filter((label) => checkOf(label) === "cv");
  const first = { title: item.title, requirements: open, jobs: askJobs, skills };
  const company = companies[provider];
  const answer = checkScoring(await company.ask(key, "judge", askToCheck(cv, first)), first);
  result.provider = provider;
  result.model = company.models.judge;
  if (answer.relevant) result.relevant_work = answer.relevant;

  const unproven: typeof open = [];
  const add = (asked: typeof open, answers: Said[], onUnproven: (requirement: (typeof open)[number]) => void) =>
    asked.forEach((requirement, n) => {
      const found = judged(answers[n], words);
      if (found) result.results.push({ requirement: requirement.id, label: requirement.label, ...found });
      else onUnproven(requirement);
    });
  add(open, answer.answers, (one) => unproven.push(one));
  if (unproven.length === 0) return { result, wait: null };

  // Ask once more about the proof that isn't in the CV.
  const toCheck = (one: (typeof open)[number]) => void result.results.push({ requirement: one.id, label: one.label, result: "check", evidence: null });
  /** Keeps what's finished. What isn't "seen" goes back in the list, and is asked in the next request. */
  const later = (wait: Wait | null) => ({ result: { ...result, seen: result.seen.filter((id) => !unproven.some((one) => one.id === id)) }, wait });
  const left = OVER_MS - (Date.now() - work.started);
  if (left < SHORTEST_MS) return later(null);
  const second = { title: item.title, requirements: unproven, jobs: null, again: true };
  try {
    const again = checkScoring(await company.ask(key, "judge", askToCheck(cv, second), Math.min(READ_MS, left)), second);
    add(unproven, again.answers, toCheck);
  } catch (error) {
    note("asking again about a CV", error, provider);
    // The limit is reached just now, for example. That's not about this person.
    if (error instanceof AiError && isAboutAll(error.problem)) return later(new Wait(error.problem, error.seconds));
    unproven.forEach(toCheck);
  }
  return { result, wait: null };
}

/** The AI was paid for this answer, so a short hiccup of the database doesn't throw it away. */
async function saveWell(store: ScoreStore, ticket: string, item: ClaimedScoring, result: Scoring): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await store.save(ticket, item.id, result);
      return;
    } catch (error) {
      if (i >= 3) throw error;
      await new Promise((done) => setTimeout(done, 500 * 2 ** i));
    }
  }
}

async function doGroup(work: Work, items: ClaimedScoring[]): Promise<void> {
  const { store, ticket, key } = work;
  /** Put back without counting as a try. */
  const back: string[] = [];
  let wait: Wait | null = null;
  const waitFor = (one: Wait) => {
    if (!wait || (one.seconds ?? 0) > (wait.seconds ?? 0)) wait = one;
  };
  await Promise.all(
    items.map(async (item) => {
      try {
        const done = await check(work, item);
        await saveWell(store, ticket, item, done.result);
        if (done.wait) waitFor(done.wait);
      } catch (error) {
        if (error instanceof NoTime) {
          back.push(item.id);
          return;
        }
        if (!(error instanceof Wait)) note("scoring a CV", error, key.provider);
        if (error instanceof Wait) waitFor(error);
        else if (error instanceof AiError && isAboutAll(error.problem)) waitFor(new Wait(error.problem, error.seconds));
        else if (error instanceof ReaderDidNotStart) waitFor(new Wait("ours"));
        else {
          const problem: ReadingProblem = error instanceof AiError ? (error.problem as ReadingProblem) : "ours";
          // The database is having trouble, so the others wait a moment too.
          if (error instanceof StoreError) waitFor(new Wait("ours"));
          await store.release(ticket, [item.id], { problem, key }).catch(() => {});
          return;
        }
        back.push(item.id);
      }
    }),
  );
  const hold = wait as Wait | null;
  if (back.length > 0 || hold) await store.release(ticket, back, { hold: hold ? { reason: hold.reason, seconds: hold.seconds } : undefined, key });
}

/**
 * Checks the next group and says how far everything is. `opened` is for when
 * someone opens the app: then it only looks whether something is left.
 */
export async function workOnScores(store: ScoreStore, files: CvStore, key: AiKey | null, input: { now: boolean; opened: boolean; started: number }): Promise<ScoringAnswer> {
  if (!key) return { answer: "no-key", jobs: [] };
  // Without a virus scanner, files are only opened while building the app.
  if (!canImport()) return { answer: "idle", jobs: [] };
  await store.queue();
  if (input.opened) {
    const jobs = await store.progress();
    return { answer: jobs.length > 0 ? "more" : "idle", jobs };
  }
  const claim = await store.claim({ most: companies[key.provider].together, seconds: WORK_SECONDS, now: input.now });
  if (claim.answer === "work") await doGroup({ store, files, ticket: claim.ticket, key, started: input.started }, claim.items);
  return {
    answer: claim.answer === "work" ? "more" : claim.answer,
    ...(claim.answer === "held" && { hold: { reason: claim.reason, seconds: claim.seconds } }),
    jobs: await store.progress(),
  };
}
