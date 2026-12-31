import "server-only";

import { createHash } from "node:crypto";
import type { FetchMessageObject, ImapFlow, MessageStructureObject } from "imapflow";
import { cleanLine } from "./clean-text";
import type { EmailPart } from "./cv-signs";

// Turns what the mail server sends into a small, clean description of each
// email. Attachments are only listed here, never downloaded (importing does
// that, see fetch-files.ts). The text is read for a moment to look for a job
// or a link, and is never stored.

export type ReadEmail = {
  uid: number;
  fingerprint: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  receivedAt: Date;
  /** The attachments, and pictures inside the email. */
  parts: EmailPart[];
  /** Where the text is. */
  textParts: TextPart[];
  /** The server's list of files made no sense, so we can't tell what's in it. */
  unreadable: boolean;
  /** Another email is attached to this one. */
  holdsEmail: boolean;
};
type TextPart = { part: string; html: boolean; charset: string; encoding: string; size: number };

const asDate = (value: unknown): Date | null => {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/**
 * A code that's always the same for the same email in the same inbox, even
 * after the mail server numbers its emails again. It can't be turned back
 * into the email.
 */
function fingerprintOf(mailbox: string, message: FetchMessageObject, received: Date): string {
  const envelope = message.envelope ?? {};
  const sender = (envelope.from?.[0]?.address ?? "").toLowerCase();
  const sent = asDate(envelope.date)?.toISOString() ?? "";
  const id = (envelope.messageId ?? "").trim();
  const known = id ? ["id", id, sender, sent] : ["no-id", received.toISOString(), sender, sent, String(message.size ?? ""), envelope.subject ?? ""];
  return createHash("sha256").update(JSON.stringify([mailbox, ...known])).digest("hex");
}

/** Goes through the parts of an email. A strange email can't make it run for long. */
function listParts(root: MessageStructureObject | undefined) {
  const parts: EmailPart[] = [];
  const textParts: TextPart[] = [];
  let left = 300;
  let holdsEmail = false;
  const visit = (node: MessageStructureObject, related: boolean, attached: boolean, depth: number) => {
    if (left-- <= 0 || depth > 20) return;
    const type = (node.type ?? "").toLowerCase();
    if (type === "message/rfc822") holdsEmail = true;
    if (node.childNodes?.length) {
      // An email attached to this one: its files count, its text doesn't.
      const inside = attached || type === "message/rfc822";
      for (const child of node.childNodes) visit(child, type === "multipart/related", inside, depth + 1);
      return;
    }
    const name = String(node.dispositionParameters?.filename ?? node.parameters?.name ?? "").slice(0, 2000);
    const disposition = (node.disposition ?? "").toLowerCase();
    const encoding = (node.encoding ?? "7bit").toLowerCase();
    const size = Number(node.size) || 0;
    // The text of a one-part email has no number of its own. It's part 1.
    const part = node.part ?? "1";
    if ((type === "text/plain" || type === "text/html") && disposition !== "attachment" && !name) {
      if (!attached) textParts.push({ part, html: type === "text/html", charset: String(node.parameters?.charset ?? "utf-8"), encoding, size });
      return;
    }
    if (type.startsWith("multipart/")) return;
    parts.push({ part, type, name, size, encoding, inline: disposition === "inline", embedded: Boolean(node.id) && (related || disposition === "inline") });
  };
  if (root) visit(root, false, false, 0);
  return { parts, textParts, holdsEmail };
}

export function describeEmail(message: FetchMessageObject, mailbox: string): ReadEmail {
  const envelope = message.envelope ?? {};
  const from = envelope.from?.[0] ?? envelope.sender?.[0] ?? {};
  const received = asDate(message.internalDate) ?? asDate(envelope.date) ?? new Date();
  const { parts, textParts, holdsEmail } = listParts(message.bodyStructure);
  // A date far in the future or the past is a mistake, or a trick to stay on top.
  const likely = received.getTime() > Date.UTC(1990, 0) && received.getTime() < Date.now() + 86_400_000;
  return {
    uid: message.uid,
    fingerprint: fingerprintOf(mailbox, message, received),
    fromName: cleanLine(from.name, 200),
    fromEmail: cleanLine(from.address, 320),
    subject: cleanLine(envelope.subject, 1000),
    receivedAt: likely ? received : new Date(),
    parts,
    textParts,
    unreadable: !message.bodyStructure,
    holdsEmail,
  };
}

/** The most of one email's text to look at. A cover letter is far shorter. */
const MAX_TEXT = 64 * 1024;
const MAX_HTML = 192 * 1024;

function decodeQuotedPrintable(bytes: Buffer): Buffer {
  const out = Buffer.allocUnsafe(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0x3d) {
      out[n++] = bytes[i];
      continue;
    }
    const pair = bytes.toString("latin1", i + 1, i + 3);
    if (/^[0-9a-f]{2}$/i.test(pair)) {
      out[n++] = parseInt(pair, 16);
      i += 2;
    } else {
      // "=" at the end of a line joins it to the next one.
      while (i + 1 < bytes.length && (bytes[i + 1] === 0x20 || bytes[i + 1] === 0x09)) i++;
      if (bytes[i + 1] === 0x0d) i++;
      if (bytes[i + 1] === 0x0a) i++;
    }
  }
  return out.subarray(0, n);
}

/** Email carries everything as text. This gives back what was sent. */
export function decodeBytes(bytes: Buffer, encoding: string): Buffer {
  if (encoding === "base64") return Buffer.from(bytes.toString("latin1"), "base64");
  return encoding === "quoted-printable" ? decodeQuotedPrintable(bytes) : bytes;
}

export function decodeText(bytes: Buffer, encoding: string, charset: string): string {
  const raw = decodeBytes(bytes, encoding);
  try {
    return new TextDecoder(charset.trim() || "utf-8").decode(raw);
  } catch {
    return new TextDecoder("utf-8").decode(raw);
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é" };
const decodeEntities = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (whole, decimal, hex, name) => {
    if (name) return ENTITIES[String(name).toLowerCase()] ?? whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

/** Takes out everything between two marks, such as <style> and </style>. */
function without(html: string, start: string, end: string): string {
  const lower = html.toLowerCase();
  // A few letters change length in lower case. Then leave it as it is.
  if (lower.length !== html.length) return html;
  let out = "";
  let at = 0;
  for (;;) {
    const from = lower.indexOf(start, at);
    if (from < 0) return out + html.slice(at);
    out += `${html.slice(at, from)} `;
    const to = lower.indexOf(end, from + start.length);
    if (to < 0) return out;
    at = to + end.length;
  }
}

/** The words of an HTML email, followed by the addresses its links go to. It's never shown or run. */
export function textOfHtml(html: string): string {
  let body = html;
  for (const [start, end] of [["<!--", "-->"], ["<style", "</style"], ["<script", "</script"], ["<head", "</head"]]) body = without(body, start, end);
  const links = [...body.matchAll(/\bhref=["']?([^"'\s<>]{8,2000})/gi)].slice(0, 200).map((m) => decodeEntities(m[1]));
  return `${decodeEntities(body.replace(/<[^<>]*>/g, " "))}\n${links.join("\n")}`;
}

/**
 * Reads the text of several emails with as few questions to the server as
 * possible. `withLinks` also reads the HTML copy, where a link may hide
 * behind words such as "my CV".
 */
export async function readTexts(inbox: ImapFlow, emails: { email: ReadEmail; withLinks: boolean }[]): Promise<Map<number, string>> {
  const wanted = new Map<string, Map<number, TextPart>>();
  for (const { email, withLinks } of emails) {
    const plain = email.textParts.filter((p) => !p.html).slice(0, 2);
    const html = email.textParts.filter((p) => p.html).slice(0, 2);
    for (const part of plain.length === 0 || withLinks ? [...plain, ...html] : plain) {
      const key = `${part.part}|${part.html ? MAX_HTML : MAX_TEXT}`;
      if (!wanted.has(key)) wanted.set(key, new Map());
      wanted.get(key)!.set(email.uid, part);
    }
  }

  const texts = new Map<number, string>();
  for (const [key, parts] of wanted) {
    const [part, maxLength] = key.split("|");
    // The answers of 20 emails at a time stay small enough to hold.
    const uids = [...parts.keys()];
    for (let i = 0; i < uids.length; i += 20) {
      const range = uids.slice(i, i + 20).join(",");
      for await (const message of inbox.fetch(range, { uid: true, bodyParts: [{ key: part, start: 0, maxLength: Number(maxLength) }] }, { uid: true })) {
        const details = parts.get(message.uid);
        const bytes = message.bodyParts?.get(part.toLowerCase());
        if (!details || !bytes) continue;
        const decoded = decodeText(bytes, details.encoding, details.charset);
        texts.set(message.uid, `${texts.get(message.uid) ?? ""}\n${details.html ? textOfHtml(decoded) : decoded}`);
      }
    }
  }
  return texts;
}
