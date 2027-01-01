import "server-only";

import { isOurs, isRobotOrJobBoard, type OurAddresses } from "@/lib/cv/addresses";
import { StoreError, type CvStore, type StoredFile } from "@/lib/cv/cv-store";
import { asYears, countExperience, jobText } from "@/lib/cv/experience";
import { readOwner } from "@/lib/cv/owner";
import { ReaderDidNotStart } from "@/lib/cv/read-file";
import { canImport, scanFile, scannerConnected } from "@/lib/cv/scan";
import { cvsToRead } from "@/lib/cv/sort-files";
import { companies } from "./companies";
import { AiError } from "./company";
import { decide } from "./decide";
import { askAbout, checkAnswer, type CvDetails } from "./form";
import { prepareCv, type Ready } from "./prepare";
import type { AiKey, ClaimedReading, ReadingStore, Result } from "./reading-store";
import type { HoldReason, ReadingAnswer, ReadingProblem } from "./readings";

// Reads the next few CVs of the list with the company's own AI key, then
// stops. The page asks again until nothing is left. The database gives each
// CV to one request only, so a double click or a second tab never pays twice.

/** After this, the database takes it that the request was cut off. The route stops before it. */
const WORK_SECONDS = 200;
/** Don't send another CV after this long. An answer can take 80 seconds. */
const ENOUGH_MS = 80_000;
/** How many people's files are looked at in one go. */
const PEOPLE = 40;
const SORT_MS = 10_000;

/** Every CV waits: it's not this one's fault. */
export class Wait extends Error {
  readonly reason: HoldReason;
  readonly seconds: number | undefined;
  constructor(reason: HoldReason, seconds?: number) {
    super(`Waiting: ${reason}`);
    this.name = "Wait";
    this.reason = reason;
    this.seconds = seconds;
  }
}

/** For whoever runs the app. Never the message: it could repeat words from the CV, or a part of the key. */
export function note(what: string, error: unknown, provider: string) {
  if (error instanceof StoreError) return; // Written down where it happened.
  if (error instanceof AiError) {
    console.error(`AI: ${what} didn't work (${[provider, error.problem, error.status].filter(Boolean).join(", ")}).`);
    return;
  }
  const { name, code, stack } = error instanceof Error ? (error as NodeJS.ErrnoException) : { name: typeof error };
  const places = stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 4).map((line) => line.trim());
  console.error(`AI: ${what} didn't work (${[name, code].filter(Boolean).join(", ")}).`, ...(places ?? []));
}

export const isAboutAll = (problem: AiError["problem"]): problem is "key" | "access" | "credit" | "limit" | "down" =>
  problem === "key" || problem === "access" || problem === "credit" || problem === "limit" || problem === "down";

/** Finds out which of the new files are CVs, and puts them in the list. */
async function sortNewFiles(store: ReadingStore): Promise<void> {
  const until = Date.now() + SORT_MS;
  while (Date.now() < until) {
    const files = await store.unsortedFiles(PEOPLE);
    const fresh = files.filter((file) => !file.sorted);
    if (fresh.length === 0) return;
    const byPerson = Map.groupBy(files, (file) => file.person);
    const list = [...byPerson.values()].flatMap((theirs) => {
      const asked = theirs.map((file) => ({ ...file, text: file.text ?? "" }));
      const read = new Set([...cvsToRead(asked.filter((file) => !file.sorted || file.chosen))].map((file) => file.id));
      return theirs.filter((file) => !file.sorted).map((file) => ({ id: file.id, read: read.has(file.id) }));
    });
    await store.queue(list);
  }
}

type Work = { store: ReadingStore; files: CvStore; ticket: string; key: AiKey; ours: OurAddresses; started: number };

/** Downloads one CV, checks it for viruses when that wasn't done yet, and gets it ready to send. */
export async function openCv(files: CvStore, file: StoredFile): Promise<Ready> {
  const bytes = await files.readFile(file);
  if (file.scan_status === "pending" && scannerConnected()) {
    const answer = await scanFile(bytes).catch(() => "not-working" as const);
    if (answer === "clean" || answer === "unsafe") await files.noteScan(file, answer === "clean" ? "clean" : "infected");
    if (answer === "unsafe") throw new AiError("file");
    if (answer !== "clean") throw new Wait("scanner");
  }
  return prepareCv(bytes);
}

/** What's saved: the details to show, and what HR should check. */
function resultOf(answer: CvDetails, ready: Ready, { file, person }: ClaimedReading, ours: OurAddresses, by: Pick<Result, "provider" | "model">): Result {
  const notTheirs = (address: string) => isRobotOrJobBoard(address) || isOurs(address, ours);
  const found = readOwner(ready.words ?? "", { senderName: person.full_name, fileName: file.file_name }, notTheirs);
  const notes = [...ready.notes];
  if (answer.forAi && !notes.includes("for-ai")) notes.push("for-ai");

  const current = answer.jobs.find((job) => job.current);
  let education = "";
  for (const line of answer.education) if (education.length + line.length < 499) education += (education && "\n") + line;
  return {
    answer,
    ...by,
    from_scan: ready.words === null,
    notes,
    ...decide(answer, person, ready.words, found, notTheirs),
    current_job: current ? jobText(current).slice(0, 200).toWellFormed() || null : null,
    city: answer.city,
    // Counted here, from the dates. The AI isn't asked.
    years_experience: asYears(countExperience(answer.jobs, new Date()).months),
    education: education || null,
    education_level: answer.educationLevel,
    skills: answer.skills,
    work_history: answer.jobs,
  };
}

/** The AI was paid for this answer, so a short hiccup of the database doesn't throw it away. */
async function saveWell(store: ReadingStore, ticket: string, reading: string, result: Result): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await store.save(ticket, reading, result);
      return;
    } catch (error) {
      if (i >= 3) throw error;
      await new Promise((done) => setTimeout(done, 500 * 2 ** i));
    }
  }
}

async function readOne(work: Work, item: ClaimedReading): Promise<void> {
  const ready = await openCv(work.files, item.file);
  const { provider, key } = work.key;
  const company = companies[provider];
  let answer: CvDetails;
  let by: Pick<Result, "provider" | "model">;
  if (item.known) {
    answer = item.known.answer;
    by = { provider: item.known.provider, model: item.known.model };
  } else {
    if (Date.now() - work.started > ENOUGH_MS) throw new NoTime();
    answer = checkAnswer(await company.ask(key, "read", askAbout(ready.cv)));
    by = { provider, model: company.models.read };
    // A blank page, or something that isn't a CV. It mustn't replace anything.
    if (answer.jobs.length === 0 && answer.skills.length === 0 && answer.education.length === 0) throw new AiError("empty");
  }
  await saveWell(work.store, work.ticket, item.id, resultOf(answer, ready, item, work.ours, by));
}

/** Left for the next request. */
class NoTime extends Error {}

async function doGroup(work: Work, items: ClaimedReading[]): Promise<void> {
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
        await readOne(work, item);
      } catch (error) {
        if (error instanceof NoTime) {
          back.push(item.id);
          return;
        }
        if (!(error instanceof Wait)) note("reading a CV", error, key.provider);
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
 * Reads the next group and says how far everything is. `opened` is for when
 * someone opens the app: then it only looks whether something is left.
 */
export async function workOnReadings(store: ReadingStore, files: CvStore, input: { now: boolean; opened: boolean }): Promise<ReadingAnswer> {
  const started = Date.now();
  const key = await store.readKey();
  if (!key) return { answer: "no-key", progress: await store.progress() };
  // Without a virus scanner, files are only opened while building the app.
  if (!canImport()) return { answer: "idle", progress: { left: 0, read: 0, failed: 0 } };
  await sortNewFiles(store);
  if (input.opened) {
    const progress = await store.progress();
    return { answer: progress.left > 0 ? "more" : "idle", progress };
  }
  const claim = await store.claim({ most: companies[key.provider].together, seconds: WORK_SECONDS, now: input.now });
  if (claim.answer === "work") await doGroup({ store, files, ticket: claim.ticket, key, ours: await files.ourAddresses(), started }, claim.items);
  return {
    answer: claim.answer === "work" ? "more" : claim.answer,
    ...(claim.answer === "held" && { hold: { reason: claim.reason, seconds: claim.seconds } }),
    progress: await store.progress(),
  };
}
