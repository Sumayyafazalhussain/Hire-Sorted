import "server-only";

import { ImapFlow } from "imapflow";
import { createTransport } from "nodemailer";
import { publicAddressOf } from "./addresses";
import { MailError, type MailProblem } from "./problems";

// The only place that connects to a mail server. Every connection looks the
// name up again, goes to the checked address, is encrypted from the start of
// signing in, and stops if the server's certificate isn't right. Nothing the
// server says, and no password, is ever logged.

export const READING_PORT = 993;
export const SENDING_PORTS = [465, 587] as const;
export type SendingPort = (typeof SENDING_PORTS)[number];

export type SignIn = { email: string; password: string };

/** Google shows app passwords with spaces in them, which aren't part of the password. */
export function cleanAppPassword(value: string): string {
  const typed = value.trim();
  return /^[a-z]{4}(?:\s[a-z]{4}){3}$/i.test(typed) ? typed.replace(/\s/g, "") : typed;
}

const NO_ANSWER = new Set([
  "CONNECT_TIMEOUT",
  "GREETING_TIMEOUT",
  "UPGRADE_TIMEOUT",
  "ETIMEOUT",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "EHOSTDOWN",
  "ENETUNREACH",
  "ENETDOWN",
  "EPIPE",
  "ETHROTTLE",
  "NoConnection",
  "EConnectionClosed",
  "ClosedAfterConnectText",
  "ClosedAfterConnectTLS",
  "ECONNECTION",
  "ESOCKET",
  "EDNS",
]);
const CERTIFICATE = /CERT|SELF_SIGNED|UNABLE_TO_(?:GET|VERIFY|DECODE)|INVALID_CA|HOSTNAME_MISMATCH/;
/** Answered, but not in a way a mail server with a secure connection does. */
const NOT_A_MAIL_SERVER = /^(?:ERR_SSL|EPROTO|InvalidResponse|STARTTLS_INJECTION|EPROTOCOL|ETLS)/;

type MailLibraryError = Error & {
  code?: string;
  /** nodemailer puts its own code in `code` and keeps the first one here. */
  originalCode?: string;
  cause?: unknown;
  authenticationFailed?: boolean;
  serverResponseCode?: string;
  responseCode?: number;
};

/** Turns any error into one of our short codes. */
export function problemFrom(error: unknown): MailProblem {
  if (error instanceof MailError) return error.problem;
  const e = (error ?? {}) as MailLibraryError;
  // "Try again later" and the like say nothing about the password.
  if (e.authenticationFailed) {
    return ["UNAVAILABLE", "INUSE", "LIMIT", "SERVERBUG", "CONTACTADMIN"].includes(e.serverResponseCode ?? "") ? "no-answer" : "password";
  }
  if (e.code === "EAUTH") return e.responseCode !== undefined && e.responseCode < 500 ? "no-answer" : "password";
  const codes = [e.originalCode, e.code, (e.cause as MailLibraryError | undefined)?.code].filter((code) => typeof code === "string");
  if (codes.some((code) => CERTIFICATE.test(code))) return "certificate";
  if (codes.some((code) => NOT_A_MAIL_SERVER.test(code))) return "server";
  if (codes.some((code) => NO_ANSWER.has(code))) return "no-answer";
  return "broken";
}

/** The other side ended the connection. Being slow isn't the same. */
const isLost = (error: unknown) =>
  ["NoConnection", "EConnectionClosed", "ECONNRESET", "EPIPE"].includes((error as MailLibraryError | null)?.code ?? "");

const secure = (host: string) => ({
  servername: host,
  rejectUnauthorized: true,
  minVersion: "TLSv1.2" as const,
});

/**
 * Opens the main Inbox folder for reading only, runs `read`, and always closes
 * the connection. After `limitMs` it's closed whatever it's doing.
 */
export async function withInbox<T>(
  server: { host: string } & SignIn,
  limitMs: number,
  read: (inbox: ImapFlow) => Promise<T>,
): Promise<T> {
  const { host, address } = await publicAddressOf(server.host);
  const client = new ImapFlow({
    host: address,
    port: READING_PORT,
    secure: true,
    servername: host,
    tls: secure(host),
    auth: { user: server.email, pass: server.password },
    logger: false,
    emitLogs: false,
    disableAutoIdle: true,
    // Text comes as it was sent, and is decoded here (see read-email.ts).
    disableBinary: true,
    clientInfo: { name: "HireSorted", version: false, vendor: false, os: false, "support-url": false },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    // A broken or hostile server can't fill the memory.
    maxLineLength: 4 * 1024 * 1024,
    maxLiteralSize: 2 * 1024 * 1024,
    maxResponseSize: 8 * 1024 * 1024,
    maxResponseTokens: 200_000,
  });
  // A lost connection also fails the command that was running, but only this
  // says why it was lost. Without it, the whole server would stop.
  let lost: unknown;
  client.on("error", (error) => (lost ??= error));

  let timer: NodeJS.Timeout | undefined;
  let opening = true;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new MailError("no-answer"));
      client.close();
    }, limitMs);
  });
  const work = (async () => {
    await client.connect();
    const opened = await client.mailboxOpen("INBOX", { readOnly: true });
    if (!opened.readOnly) throw new MailError("broken");
    opening = false;
    return await read(client);
  })();
  // If the time runs out first, this one's own error has nobody waiting for it.
  work.catch(() => {});
  try {
    return await Promise.race([work, late]);
  } catch (error) {
    if (error instanceof MailError) throw error;
    const reason = isLost(error) && lost ? lost : error;
    const problem = problemFrom(reason);
    throw new MailError(problem, !opening && (problem === "broken" || isLost(reason)));
  } finally {
    clearTimeout(timer);
    client.close();
  }
}

/** Signs in and opens the Inbox, then leaves. Throws a MailError if it can't. */
export async function testReading(server: { host: string } & SignIn): Promise<void> {
  await withInbox(server, 25_000, async () => {});
}

/** Signs in to the sending server, then leaves. No email is sent. */
export async function testSending(server: { host: string; port: SendingPort } & SignIn): Promise<void> {
  const { host, address } = await publicAddressOf(server.host);
  const transport = createTransport({
    host: address,
    port: server.port,
    secure: server.port === 465,
    requireTLS: true,
    tls: secure(host),
    auth: { user: server.email, pass: server.password },
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 10_000,
  });
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MailError("no-answer")), 15_000);
  });
  const work = transport.verify();
  work.catch(() => {});
  try {
    await Promise.race([work, late]);
  } catch (error) {
    throw new MailError(problemFrom(error));
  } finally {
    clearTimeout(timer);
    transport.close();
  }
}
