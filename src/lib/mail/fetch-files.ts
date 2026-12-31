import "server-only";

import type { ImapFlow } from "imapflow";
import { MAX_BYTES, MAX_BYTES_IN_EMAIL, MAX_FILES_IN_EMAIL } from "@/lib/cv/limits";
import type { ProblemFile } from "@/lib/cv/outcomes";
import { looksForwarded, type Sender } from "@/lib/cv/sort-files";
import { couldBeCv, type EmailPart } from "./cv-signs";
import { decodeBytes, describeEmail, readTexts } from "./read-email";

// Downloads the CV files of one email, when it's imported and never before.
// The mailbox is open for reading only, so nothing in it changes: the email
// doesn't even become "read".

export type WantedEmail = { uid: number | null; uidValidity: string | null; fingerprint: string };
export type EmailFiles = {
  sender: NonNullable<Sender>;
  files: { name: string; bytes: Buffer }[];
  /** Files that weren't downloaded, and why. */
  problems: ProblemFile[];
};

/** Asked for in pieces, so no answer is bigger than the connection allows. */
const PIECE = 1_500_000;

async function download(inbox: ImapFlow, uid: number, part: EmailPart): Promise<Buffer | "too-big"> {
  // Written as text, a file is about a third bigger.
  const most = MAX_BYTES * (part.encoding === "quoted-printable" ? 3.1 : 1.4);
  const pieces: Buffer[] = [];
  let size = 0;
  for (;;) {
    const message = await inbox.fetchOne(String(uid), { uid: true, bodyParts: [{ key: part.part, start: size, maxLength: PIECE }] }, { uid: true });
    const piece = message ? message.bodyParts?.get(part.part.toLowerCase()) : undefined;
    if (!piece?.length) break;
    pieces.push(piece);
    size += piece.length;
    if (size > most) return "too-big";
    if (piece.length < PIECE) break;
  }
  const bytes = decodeBytes(Buffer.concat(pieces), part.encoding);
  return bytes.length > MAX_BYTES ? "too-big" : bytes;
}

/** "gone" when it isn't in the mailbox any more, "renumbered" when the server gave its emails new numbers. */
export async function fetchFiles(inbox: ImapFlow, mailbox: string, wanted: WantedEmail): Promise<EmailFiles | "gone" | "renumbered"> {
  if (wanted.uid === null || !inbox.mailbox || String(inbox.mailbox.uidValidity) !== wanted.uidValidity) return "renumbered";
  const query = { uid: true, envelope: true, bodyStructure: true, internalDate: true, size: true };
  const message = await inbox.fetchOne(String(wanted.uid), query, { uid: true });
  if (!message) return "gone";
  const email = describeEmail(message, mailbox);
  if (email.fingerprint !== wanted.fingerprint) return "gone";

  const text = (await readTexts(inbox, [{ email, withLinks: false }])).get(email.uid) ?? "";
  const found = email.parts
    .flatMap((part) => {
      const file = couldBeCv(part);
      return file ? [{ part, file }] : [];
    })
    // When there are too many, documents come before pictures.
    .sort((a, b) => Number(a.file.type === "image") - Number(b.file.type === "image"));

  const files: EmailFiles["files"] = [];
  const problems: ProblemFile[] = [];
  let together = 0;
  for (const { part, file } of found) {
    if (files.length >= MAX_FILES_IN_EMAIL || together > MAX_BYTES_IN_EMAIL) {
      problems.push({ name: file.name, problem: "too-many" });
      continue;
    }
    const bytes = file.size > MAX_BYTES * 1.1 ? "too-big" : await download(inbox, email.uid, part);
    if (bytes === "too-big") {
      problems.push({ name: file.name, problem: "too-big" });
      continue;
    }
    together += bytes.length;
    files.push({ name: file.name, bytes });
  }
  return {
    sender: { name: email.fromName, email: email.fromEmail, forwarded: email.holdsEmail || looksForwarded(email.subject, text) },
    files,
    problems,
  };
}
