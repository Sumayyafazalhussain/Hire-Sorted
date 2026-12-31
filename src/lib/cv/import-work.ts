import "server-only";

import { createHash } from "node:crypto";
import { cleanFileName, cleanLine } from "@/lib/mail/clean-text";
import { problemFrom, withInbox } from "@/lib/mail/connect";
import { fetchFiles, type EmailFiles } from "@/lib/mail/fetch-files";
import { openInboxStore } from "@/lib/mail/inbox-store";
import { checkInbox } from "@/lib/mail/load-emails";
import { MailError } from "@/lib/mail/problems";
import { savedConnection } from "@/lib/mail/saved-connection";
import { StoreError, type ClaimedItem, type CvStore, type PersonToSave } from "./cv-store";
import { CAN_BE_A_CV, HEAD_BYTES, kindOf, type FileKind } from "./file-kind";
import type { HoldReason, NextAnswer } from "./imports";
import { MAX_BYTES } from "./limits";
import type { ImportOutcome, ProblemFile } from "./outcomes";
import { readFile, ReaderDidNotStart } from "./read-file";
import { canImport, scanFile, scannerConnected, unscannedIsFine } from "./scan";
import { isScan, matchPerson, sortFiles, type Sender, type SortFile } from "./sort-files";

// Does the next few CVs of the import list, then stops. The page asks again
// until nothing is left, so no request takes long and an import can stop and
// go on at any moment. The database gives each CV to one request only, and
// saves a person, their job and their files in one step.

/** How many emails or files one request does. */
const GROUP = 3;
/** Don't start another one after this long. */
const ENOUGH_MS = 30_000;
/** The longest one connection to the mail server may take. */
const MAIL_MS = 60_000;
/** The longest reading the files of one email may take together. */
const FILES_MS = 45_000;
/** After this, the database takes it that the request was cut off. The routes stop before it. */
const WORK_SECONDS = 200;

/** Everything waits: it's not this CV's fault. */
class Hold extends Error {
  readonly reason: HoldReason;
  readonly seconds: number;
  constructor(reason: HoldReason, seconds: number) {
    super(`Waiting: ${reason}`);
    this.name = "Hold";
    this.reason = reason;
    this.seconds = seconds;
  }
}

const holdFor = (problem: MailError["problem"]): Hold =>
  problem === "ours" ? new Hold("ours", 20) : problem === "password" ? new Hold("password", 600) : new Hold("mail", 60);

/**
 * Writes down what went wrong with one CV, for whoever runs the app. Only the
 * kind of error and the place in our code: its message could repeat words
 * from the CV.
 */
function note(error: unknown) {
  if (error instanceof StoreError) return; // Written down where it happened.
  const { name, code, stack } = error instanceof Error ? (error as NodeJS.ErrnoException) : { name: typeof error };
  const places = stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 4).map((line) => line.trim());
  console.error(`CVs: importing one didn't work (${[name, code].filter(Boolean).join(", ")}).`, ...(places ?? []));
}

type Ready = SortFile & { bytes: Buffer; kind: FileKind; sha256: string; scan_status: "pending" | "clean" };

const TYPES: Partial<Record<FileKind, { ending: string; type: string }>> = {
  pdf: { ending: "pdf", type: "application/pdf" },
  zip: { ending: "docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  ole: { ending: "doc", type: "application/msword" },
  jpeg: { ending: "jpg", type: "image/jpeg" },
  png: { ending: "png", type: "image/png" },
};

/** Every check a file goes through: its real type, its size, the virus scanner, and whether it can be read. */
async function check(file: { name: string; bytes: Buffer }): Promise<Ready | ProblemFile> {
  const { name, bytes } = file;
  const kind = kindOf(bytes.subarray(0, HEAD_BYTES));
  if (!CAN_BE_A_CV.has(kind)) return { name, problem: "unsupported", kind };
  if (bytes.length > MAX_BYTES) return { name, problem: "too-big" };

  // Scanned before it's opened.
  let scan_status: Ready["scan_status"] = "pending";
  if (scannerConnected()) {
    const answer = await scanFile(bytes).catch(() => "not-working" as const);
    if (answer === "unsafe") return { name, problem: "unsafe" };
    if (answer !== "clean") throw new Hold("scanner", 60);
    scan_status = "clean";
  } else if (!unscannedIsFine()) {
    throw new Hold("scanner", 600);
  }

  const { result, problem } = await readFile(bytes);
  if (!result) return { name, problem };
  // The database can't store a letter with the number 0, or half an emoji.
  const text = result.text.replace(/\u0000/g, "").toWellFormed();
  return { name, bytes, kind, type: result.type, text, scan_status, sha256: createHash("sha256").update(bytes).digest("hex") };
}

/** What to say about an email or upload that gave no person. */
function outcomeOf(problems: ProblemFile[]): ImportOutcome {
  const has = (...wanted: ProblemFile["problem"][]) => problems.some((p) => wanted.includes(p.problem));
  if (has("unsafe")) return "unsafe";
  if (has("password", "damaged", "limits")) return "unreadable";
  if (has("too-big", "too-many")) return "too-big";
  return has("unsupported") ? "unsupported" : "not-cv";
}

type Found = { files: EmailFiles["files"]; problems: ProblemFile[]; sender: Sender };
type Checked = { ready: Ready[]; problems: ProblemFile[]; sender: Sender };

/** Checks every file of one email or upload. */
async function checkAll(found: Found): Promise<Checked> {
  const problems = [...found.problems];
  const ready: Ready[] = [];
  const until = Date.now() + FILES_MS;
  for (const file of found.files) {
    const checked = Date.now() < until ? await check(file) : ({ name: file.name, problem: "limits" } as const);
    if ("problem" in checked) problems.push(checked);
    else ready.push(checked);
  }
  return { ready, problems, sender: found.sender };
}

type Work = { store: CvStore; ticket: string; ours: { inbox: string | null; members: string[] } };

/** Saves the person or people the checked files belong to. */
async function saveOne({ store, ticket, ours }: Work, item: ClaimedItem, { ready, problems, sender }: Checked) {
  const people = sortFiles(ready, sender, ours, problems);
  if (people.length === 0) {
    await store.save({ item: item.id, ticket, outcome: outcomeOf(problems), people: [], problems });
    return;
  }

  // The files go first. If anything stops now, they're written again or cleared away after a day.
  const paths = new Map<Ready, string>();
  const keep = people.flatMap((person) => person.files);
  await Promise.all(
    keep.map(async (file, n) => {
      const { ending, type } = TYPES[file.kind]!;
      paths.set(file, await store.storeFile(`${item.id}-${n + 1}.${ending}`, file.bytes, type));
    }),
  );

  for (let i = 0; i < 6; i++) {
    let added = 0;
    let kept = 0;
    const rows: PersonToSave[] = [];
    for (const person of people) {
      const phone = person.phone === null ? null : cleanLine(person.phone, 50) || null;
      const known = await store.findPeopleLike({ email: person.email, phone, sha256: person.files.map((f) => f.sha256) });
      const match = matchPerson(person, known);
      // Uploading the same file again doesn't keep it twice.
      const again = item.source === "upload" && known.some((k) => k.id === match.joins && k.same_file);
      if (!match.joins) added++;
      if (!again) kept++;
      rows.push({
        joins: match.joins,
        seen: known.map((k) => k.id),
        full_name: cleanLine(person.name, 200) || "Name not found",
        email: person.email,
        phone,
        details_from: person.detailsFrom,
        shares_email: match.sharesEmail,
        scanned: isScan(person.files[0]),
        duplicates: match.duplicates,
        files: again
          ? []
          : person.files.map((file) => ({
              path: paths.get(file)!,
              name: cleanFileName(file.name) || "CV",
              type: file.type,
              size: file.bytes.length,
              scanned: isScan(file),
              scan_status: file.scan_status,
              sha256: file.sha256,
              text: file.text,
            })),
      });
    }
    const outcome: ImportOutcome = kept === 0 ? "same-file" : added > 0 ? "imported" : "merged";
    const { answer } = await store.save({ item: item.id, ticket, outcome, people: rows, problems });
    // Someone with the same address was added just now. Compare again.
    if (answer === "look-again") continue;
    let extra: string[] = [];
    if (answer === "saved") {
      // A copy of a file they already had. Clearing up after a day finds it if this fails.
      const used = new Set(rows.flatMap((row) => row.files.map((file) => file.path)));
      extra = [...paths.values()].filter((path) => !used.has(path));
    } else if (!(await store.workspaceExists())) {
      // The workspace was deleted meanwhile, so nothing of it may stay behind.
      extra = [...paths.values()];
    }
    if (extra.length > 0) await store.removeFiles(extra).catch(() => {});
    return;
  }
  throw new StoreError();
}

/** Downloads the files of these emails over one connection, then closes it. */
async function download(emails: ClaimedItem[], started: number): Promise<{ found: Map<string, EmailFiles | "gone" | "renumbered">; failed: string | null; hold: Hold | null }> {
  const found = new Map<string, EmailFiles | "gone" | "renumbered">();
  let current: string | null = null;
  try {
    const inbox = await openInboxStore();
    const [connection, password] = inbox ? await Promise.all([savedConnection(inbox.workspaceId), inbox.readPassword()]) : [null, null];
    // Disconnecting the inbox also takes its emails off the list.
    if (!connection) return { found, failed: null, hold: null };
    if (!password) throw new MailError("password");
    await withInbox({ host: connection.host, email: connection.email, password }, MAIL_MS, async (mailbox) => {
      for (const item of emails) {
        if (found.size > 0 && Date.now() - started > ENOUGH_MS) return;
        current = item.id;
        const { uid, uid_validity: uidValidity, fingerprint } = item.email!;
        found.set(item.id, await fetchFiles(mailbox, connection.email, { uid, uidValidity, fingerprint }));
        current = null;
      }
    });
    // The server gave its emails new numbers. A check of the inbox finds them again.
    if (inbox && [...found.values()].includes("renumbered")) await checkInbox(inbox, false);
    return { found, failed: null, hold: null };
  } catch (error) {
    // When it stopped in the middle of an email, that email may be the cause, so it counts as a try.
    return { found, failed: current, hold: holdFor(problemFrom(error)) };
  }
}

async function doGroup(store: CvStore, ticket: string, items: ClaimedItem[]): Promise<void> {
  const started = Date.now();
  const left = new Set(items.map((item) => item.id));
  const giveBack = async (ids: string[], options?: Parameters<CvStore["release"]>[2]) => {
    ids.forEach((id) => left.delete(id));
    await store.release(ticket, ids, options);
  };
  let hold: Hold | null = null;
  try {
    const ours = await store.ourAddresses();
    const emails = items.filter((item) => item.source === "inbox");
    const mail = emails.length ? await download(emails, started) : null;
    if (mail?.failed) await giveBack([mail.failed], { failed: true });
    hold = mail?.hold ?? null;

    // Files are read one at a time, because that takes memory. Saving is
    // mostly waiting, so that happens side by side.
    let turn: Promise<unknown> = Promise.resolve();
    const enough = ENOUGH_MS + (emails.length ? ENOUGH_MS : 0);
    /** Null when it's left for the next group. */
    const checkInTurn = (n: number, found: Found): Promise<Checked | null> => {
      const mine = turn.then(() => (hold || (n > 0 && Date.now() - started > enough) ? null : checkAll(found)));
      turn = mine.catch(() => {});
      return mine;
    };

    const one = async (item: ClaimedItem, n: number) => {
      try {
        let found: Found;
        if (item.source === "inbox") {
          const email = mail?.found.get(item.id);
          if (!email) return;
          if (email === "renumbered") return await giveBack([item.id], { failed: true });
          if (email === "gone") {
            await store.save({ item: item.id, ticket, outcome: "gone", people: [], problems: [] });
            left.delete(item.id);
            return;
          }
          found = email;
        } else {
          const bytes = await store.readUpload(item.id);
          if (!bytes) throw new StoreError();
          found = { files: [{ name: item.file_name ?? "CV", bytes }], problems: [], sender: null };
        }
        const checked = await checkInTurn(n, found);
        if (!checked) return;
        await saveOne({ store, ticket, ours }, item, checked);
        left.delete(item.id);
        // Checked and stored under its own name, or refused. Either way this one goes.
        if (item.source === "upload") await store.removeUpload(item.id).catch(() => {});
      } catch (error) {
        if (error instanceof Hold) {
          hold = error;
          return;
        }
        note(error);
        if (error instanceof ReaderDidNotStart) {
          // Every CV would fail the same way, so they wait instead of using up their tries.
          hold = new Hold("ours", 20);
          return;
        }
        // This one counts as a try. After three it's marked, and the others go on.
        await giveBack([item.id], { failed: true, hold: error instanceof StoreError ? { reason: "ours", seconds: 20 } : undefined });
      }
    };
    const ends = await Promise.allSettled(items.filter((item) => left.has(item.id)).map(one));
    if (ends.some((end) => end.status === "rejected")) hold = new Hold("ours", 20);
  } catch {
    hold = new Hold("ours", 20);
  }
  if (left.size > 0 || hold) await giveBack([...left], hold ? { hold: { reason: hold.reason, seconds: hold.seconds } } : undefined);
}

/**
 * Does the next group and says how far everything is. `opened` is for when
 * someone opens the app: then unfinished uploads are cleared away first.
 */
export async function workOnImports(
  store: CvStore,
  input: { sending: string[]; watch: string[]; now: boolean; opened: boolean },
): Promise<NextAnswer> {
  const removed = input.opened ? await store.tidy() : 0;
  if (!canImport()) return { answer: "idle", imports: await store.progress(input.watch), removed };
  if (input.opened) {
    // Show what's still going on straight away. The work starts with the next request.
    const imports = await store.progress(input.watch);
    if (imports.some((i) => i.state === "running")) return { answer: "more", imports, removed };
  }
  const claim = await store.claim({ most: GROUP, seconds: WORK_SECONDS, sending: input.sending, now: input.now });
  if (claim.answer === "work") await doGroup(store, claim.ticket, claim.items);
  return {
    answer: claim.answer === "work" ? "more" : claim.answer,
    ...(claim.answer === "held" && { reason: claim.reason, seconds: Number(claim.seconds) }),
    imports: await store.progress(input.watch),
    removed,
  };
}
