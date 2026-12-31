import "server-only";

import type { ImapFlow } from "imapflow";
import { createClient } from "@/lib/supabase/server";
import { problemFrom, withInbox } from "./connect";
import { clearWithoutText, decide, type Decision } from "./cv-signs";
import type { InboxStore, StoredEmail } from "./inbox-store";
import type { OpenJob } from "./match-job";
import { MailError, type MailProblem } from "./problems";
import { describeEmail, readTexts, type ReadEmail } from "./read-email";

// Loads job applications from the connected inbox. It only ever reads: the
// mailbox is opened read-only, and nothing in it is marked, moved or deleted.

const DAYS = 90;
/** How many emails to look at the first time. */
const FIRST_LOOK = 500;
/** How many emails to describe and save at once. */
const GROUP = 100;
/** Stop starting new groups after this long. The next check goes on from there. */
const ENOUGH_MS = 35_000;
/** Close the connection after this long, whatever it's doing. */
const LIMIT_MS = 50_000;

const DAY_MS = 86_400_000;

export type CheckResult =
  | { answer: "done"; added: number; /** Stopped for time. Check again to go on. */ more: boolean }
  | { answer: "none" | "busy" | "fresh" | "stopped" }
  | { answer: "problem"; problem: MailProblem; added: number };

/** The jobs emails are matched to, read with the person's own pass. */
export async function openJobs(workspaceId: string): Promise<OpenJob[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("id, code, title")
    .eq("workspace_id", workspaceId)
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) throw new MailError("ours");
  return data as OpenJob[];
}

type Looked = { email: ReadEmail; decision: Decision };

/** Describes a group of emails and decides about each. The text is read only where it's needed. */
async function lookAt(
  inbox: ImapFlow,
  mailbox: string,
  uids: number[],
  jobs: OpenJob[],
  options: { onlyDocuments?: boolean } = {},
): Promise<Looked[]> {
  if (uids.length === 0) return [];
  const emails: ReadEmail[] = [];
  const query = { uid: true, envelope: true, bodyStructure: true, internalDate: true, size: true };
  for await (const message of inbox.fetch(uids.join(","), query, { uid: true })) emails.push(describeEmail(message, mailbox));

  const bare = (email: ReadEmail) => decide({ subject: email.subject, parts: email.parts, text: "" }, jobs);
  const unclear = emails.filter((email) => {
    if (email.unreadable || clearWithoutText(email.subject, email.parts, jobs)) return false;
    return !options.onlyDocuments || bare(email).hasDocument;
  });
  const texts = await readTexts(inbox, unclear.map((email) => ({ email, withLinks: bare(email).files.length === 0 })));
  return emails.map((email) => ({
    email,
    decision: decide({ subject: email.subject, parts: email.parts, text: texts.get(email.uid) ?? "" }, jobs),
  }));
}

const toStore = ({ email, decision }: Looked): StoredEmail => ({
  fingerprint: email.fingerprint,
  uid: email.uid,
  from_name: email.fromName || null,
  from_email: email.fromEmail,
  subject: email.subject,
  received_at: email.receivedAt.toISOString(),
  attachments: decision.files,
  job_id: decision.jobId,
  match: decision.match,
  matched_in: decision.matchedIn,
  problem: decision.problem,
});

const windowStart = () => new Date(Date.now() - DAYS * DAY_MS);

async function search(inbox: ImapFlow, query: Parameters<ImapFlow["search"]>[0]): Promise<number[]> {
  const found = await inbox.search(query, { uid: true });
  if (!found) throw new MailError("broken");
  return found;
}

/** The newest emails by date, oldest first. `backTo` is set when older ones were left out. */
async function newest(inbox: ImapFlow, since: Date, most: number): Promise<{ uids: number[]; backTo: string | null }> {
  // Even a huge mailbox gets an answer in time.
  const all = (await search(inbox, { since })).sort((a, b) => a - b).slice(-20_000);
  if (all.length <= most) return { uids: all, backTo: null };
  // An email moved into the inbox later has a high number and an old date.
  const dates: { uid: number; at: number }[] = [];
  for await (const m of inbox.fetch(`${all[0]}:${all[all.length - 1]}`, { uid: true, internalDate: true }, { uid: true })) {
    dates.push({ uid: m.uid, at: new Date(m.internalDate ?? 0).getTime() || 0 });
  }
  const wanted = new Set(all);
  const chosen = dates.filter((d) => wanted.has(d.uid)).sort((a, b) => b.at - a.at || b.uid - a.uid).slice(0, most);
  return { uids: chosen.map((d) => d.uid).sort((a, b) => a - b), backTo: new Date(Math.min(...chosen.map((d) => d.at))).toISOString() };
}

type Server = { host: string; email: string; password: string };
type Plan = { uids: number[]; backTo: string | null };
type Group = {
  looked: Looked[];
  uids: number[];
  /** Emails the mail server or our reader couldn't make sense of. */
  unreadable: number;
  last: boolean;
  plan: Plan;
  uidValidity: string;
  uidNext: number;
};

/**
 * Goes through emails a group at a time. A stranger could send an email so
 * badly made that reading it ends the connection. Then the group is split in
 * half and tried again, until that one email is found and left out, so it
 * can't stop the rest from loading. Gives back false when time ran out.
 */
async function goThrough(
  server: Server,
  jobs: OpenJob[],
  options: { onlyDocuments?: boolean },
  makePlan: (inbox: ImapFlow, uidValidity: string) => Promise<Plan>,
  handle: (group: Group) => Promise<"go on" | "stop">,
): Promise<boolean> {
  const started = Date.now();
  let plan: Plan | null = null;
  let numbering = "";
  let groups: number[][] = [];
  const bad = new Set<number>();
  /** Emails that ended the connection once. It may have been chance, so they get a second try. */
  const suspect = new Set<number>();
  let finished = true;

  for (;;) {
    let reading = false;
    try {
      await withInbox(server, LIMIT_MS - (Date.now() - started), async (inbox) => {
        if (!inbox.mailbox) throw new MailError("broken");
        const uidValidity = String(inbox.mailbox.uidValidity);
        const uidNext = Number(inbox.mailbox.uidNext) || 1;
        if (!plan) {
          plan = await makePlan(inbox, uidValidity);
          numbering = uidValidity;
          for (let i = 0; i < plan.uids.length; i += GROUP) groups.push(plan.uids.slice(i, i + GROUP));
          // Even an empty mailbox is noted as looked at.
          if (groups.length === 0) groups.push([]);
        }
        if (uidValidity !== numbering) throw new MailError("no-answer");

        for (let isFirst = true; groups.length > 0; isFirst = false) {
          if (!isFirst && Date.now() - started > ENOUGH_MS) {
            finished = false;
            return;
          }
          const uids = groups[0];
          const readable = uids.filter((uid) => !bad.has(uid));
          reading = true;
          const looked = await lookAt(inbox, server.email, readable, jobs, options);
          reading = false;
          groups.shift();
          const unreadable = uids.length - readable.length + looked.filter((l) => l.email.unreadable).length;
          const next = await handle({ looked, uids, unreadable, last: groups.length === 0, plan, uidValidity, uidNext });
          if (next === "stop") groups = [];
        }
      });
      return finished;
    } catch (error) {
      const cutOff = error instanceof MailError && error.cutOff;
      if (!reading || !cutOff || Date.now() - started > ENOUGH_MS) throw error;
      const [group] = groups;
      if (group.length > 1) {
        const half = Math.ceil(group.length / 2);
        groups.splice(0, 1, group.slice(0, half), group.slice(half));
      } else if (group.length === 1 && !suspect.has(group[0])) {
        suspect.add(group[0]);
      } else if (group.length === 1 && !bad.has(group[0])) {
        bad.add(group[0]);
      } else {
        throw error;
      }
    }
  }
}

/**
 * Checks the inbox. `auto` is for opening the Inbox screen: then nothing
 * happens when the last check was under 5 minutes ago.
 */
export async function checkInbox(store: InboxStore, auto: boolean): Promise<CheckResult> {
  const check = await store.startCheck(auto);
  if (check.answer !== "started") return { answer: check.answer };

  let added = 0;
  let disconnected = false;
  let finished: boolean;
  try {
    const [password, jobs] = await Promise.all([store.readPassword(), openJobs(store.workspaceId)]);
    if (!password) throw new MailError("password");

    let first = false;
    finished = await goThrough(
      { host: check.host, email: check.email, password },
      jobs,
      {},
      async (inbox, uidValidity) => {
        // The first time, after a job changed, or when the server numbered
        // its emails again, so the last number means nothing.
        first = check.full || check.lastUid === null || uidValidity !== check.uidValidity;
        if (first) return await newest(inbox, windowStart(), FIRST_LOOK);
        const after = check.lastUid ?? 0;
        // "5:*" always includes the last email, even when its number is 4.
        const found = await search(inbox, { uid: `${after + 1}:*`, since: windowStart() });
        return { uids: found.filter((uid) => uid > after).sort((a, b) => a - b), backTo: null };
      },
      async ({ looked, uids, unreadable, last, plan, uidValidity, uidNext }) => {
        if (uids.length === 0 && !first) return "go on";
        const result = await store.saveEmails({
          connection: check.connection,
          uidValidity,
          // When everything was looked at, go on from the newest email there was.
          lastUid: Math.max(uids[uids.length - 1] ?? 0, last ? uidNext - 1 : 0),
          first,
          backTo: plan.backTo,
          keep: looked.filter((l) => l.decision.keep).map(toStore),
          passed: looked
            .filter((l) => !l.decision.keep)
            .map(({ email, decision }) => ({
              fingerprint: email.fingerprint,
              uid: email.uid,
              job_id: decision.jobId,
              match: decision.match,
              matched_in: decision.matchedIn,
              has_file: decision.hasDocument,
            })),
          unreadable,
        });
        added += result.added;
        first = false;
        // Someone disconnected the inbox while this was running.
        if (!result.saved) disconnected = true;
        return result.saved ? "go on" : "stop";
      },
    );
  } catch (error) {
    // Only the short code is kept. The error itself may repeat an email.
    const problem = problemFrom(error);
    await store.finishCheck(check.connection, problem);
    return { answer: "problem", problem, added };
  }
  if (disconnected) return { answer: "none" };
  await store.finishCheck(check.connection, null);
  return { answer: "done", added, more: !finished };
}

// ---------------------------------------------------------------------------
// Emails with files that weren't added
// ---------------------------------------------------------------------------

export type SkippedEmail = {
  /** Together these find the same email again for "Add to Inbox". */
  uid: number;
  uidValidity: string;
  fingerprint: string;
  from: { name: string; email: string };
  subject: string;
  receivedAt: string;
  files: string[];
};
export type SkippedResult = { emails: SkippedEmail[]; /** More than fit in the list, or in the time. */ more: boolean; /** Too badly made to show anything about. */ unreadable: number };

/** The connection details, read with the person's own pass. */
async function connectionOf(workspaceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("email_connections")
    .select("connection_id, email, imap_host, checked_back_to")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw new MailError("ours");
  return data as { connection_id: string; email: string; imap_host: string; checked_back_to: string | null } | null;
}

const SHOWN = 100;
const MOST_TO_LOOK_AT = 1500;

/** Reads the skipped emails live from the mailbox. Nothing about them is saved but the count. */
export async function listSkipped(store: InboxStore): Promise<SkippedResult | null> {
  const connection = await connectionOf(store.workspaceId);
  if (!connection) return null;
  const [password, jobs] = await Promise.all([store.readPassword(), openJobs(store.workspaceId)]);
  if (!password) throw new MailError("password");

  // Emails before this date were never looked at, so they weren't skipped.
  const backTo = connection.checked_back_to ? new Date(connection.checked_back_to) : null;
  const since = backTo && backTo > windowStart() ? backTo : windowStart();
  const found: Looked[] = [];
  let unreadable = 0;
  let numbering = "";
  let all = true;
  const finished = await goThrough(
    { host: connection.imap_host, email: connection.email, password },
    jobs,
    { onlyDocuments: true },
    async (inbox) => {
      const plan = await newest(inbox, since, MOST_TO_LOOK_AT);
      all = plan.backTo === null;
      return { ...plan, uids: plan.uids.reverse() };
    },
    async (group) => {
      numbering = group.uidValidity;
      unreadable += group.unreadable;
      // The day the first look stopped was only read in part.
      found.push(...group.looked.filter((l) => !l.decision.keep && l.decision.hasDocument && l.email.receivedAt >= since));
      return "go on";
    },
  );

  const complete = finished && all;
  const fingerprints = found.map((l) => l.email.fingerprint);
  const missing = complete
    ? new Set(await store.countSkipped(connection.connection_id, fingerprints, unreadable))
    : await notSaved(store.workspaceId, fingerprints);
  const skipped = found
    .filter((l) => missing.has(l.email.fingerprint))
    .sort((a, b) => b.email.receivedAt.getTime() - a.email.receivedAt.getTime());
  return {
    emails: skipped.slice(0, SHOWN).map(({ email, decision }) => ({
      uid: email.uid,
      uidValidity: numbering,
      fingerprint: email.fingerprint,
      from: { name: email.fromName, email: email.fromEmail },
      subject: email.subject,
      receivedAt: email.receivedAt.toISOString(),
      files: decision.files.map((file) => file.name),
    })),
    more: !complete || skipped.length > SHOWN,
    unreadable,
  };
}

async function notSaved(workspaceId: string, fingerprints: string[]): Promise<Set<string>> {
  const missing = new Set(fingerprints);
  const supabase = await createClient();
  for (let i = 0; i < fingerprints.length; i += 100) {
    const { data, error } = await supabase
      .from("inbox_messages")
      .select("fingerprint")
      .eq("workspace_id", workspaceId)
      .in("fingerprint", fingerprints.slice(i, i + 100));
    if (error) throw new MailError("ours");
    for (const row of data as { fingerprint: string }[]) missing.delete(row.fingerprint);
  }
  return missing;
}

/** Saves one skipped email. It's read again from the mailbox, so the browser can't make one up. */
export async function addSkipped(
  store: InboxStore,
  wanted: { uid: number; uidValidity: string; fingerprint: string },
): Promise<"added" | "already" | "gone"> {
  const connection = await connectionOf(store.workspaceId);
  if (!connection) return "gone";
  const [password, jobs] = await Promise.all([store.readPassword(), openJobs(store.workspaceId)]);
  if (!password) throw new MailError("password");

  return await withInbox({ host: connection.imap_host, email: connection.email, password }, 25_000, async (inbox) => {
    if (!inbox.mailbox || String(inbox.mailbox.uidValidity) !== wanted.uidValidity) return "gone";
    const [looked] = await lookAt(inbox, connection.email, [wanted.uid], jobs);
    if (!looked || looked.email.fingerprint !== wanted.fingerprint || !looked.decision.hasDocument) return "gone";
    return (await store.addSkipped(connection.connection_id, wanted.uidValidity, toStore(looked))) ? "added" : "already";
  });
}
