// What can go wrong with an inbox, in plain words. Only the short code is
// saved or logged, never what the mail server said.

export type MailProblem =
  | "password"
  | "address"
  | "server"
  | "no-answer"
  | "certificate"
  | "broken"
  /** Something on our side, such as the database. */
  | "ours";

const CODES: MailProblem[] = ["password", "address", "server", "no-answer", "certificate", "broken", "ours"];

export function asMailProblem(value: unknown): MailProblem | null {
  return CODES.find((code) => code === value) ?? null;
}

export class MailError extends Error {
  readonly problem: MailProblem;
  /** The connection was working, then ended or stopped making sense. One badly made email can cause that. */
  readonly cutOff: boolean;
  constructor(problem: MailProblem, cutOff = false) {
    super(`Mail problem: ${problem}`);
    this.problem = problem;
    this.cutOff = cutOff;
    this.name = "MailError";
  }
}

/** Which part of the form to point at. */
export const problemField = (problem: MailProblem): "password" | "host" | null =>
  problem === "password" ? "password" : problem === "broken" || problem === "ours" ? null : "host";

/** For the form, while connecting or testing. */
export function connectProblem(problem: MailProblem, host: string): string {
  switch (problem) {
    case "password":
      return "The mail server didn’t accept this email address and app password. Check both. It has to be an app password, not your normal one.";
    case "address":
      return "This server can’t be used. Enter your email provider’s public mail server, such as imap.gmail.com.";
    case "server":
      return `We couldn’t find a mail server at ${host}. Check the name for typing mistakes.`;
    case "no-answer":
      return `${host} didn’t answer. Check the name, or try again in a few minutes.`;
    case "certificate":
      return `${host} couldn’t prove it’s the right server, so nothing was sent to it. Check the name with your email provider.`;
    case "broken":
      return "The mail server gave an answer we couldn’t read. Try again in a few minutes.";
    case "ours":
      return "Something went wrong on our side, so nothing changed. Try again in a minute.";
  }
}

/** For the Inbox and Settings, when a check didn't work. */
export function checkProblem(problem: MailProblem): string {
  switch (problem) {
    case "password":
      return "The mail server didn’t accept the app password, so new emails aren’t loading.";
    case "address":
      return "This mail server can’t be used any more, so new emails aren’t loading.";
    case "server":
      return "We couldn’t find your mail server, so new emails aren’t loading.";
    case "no-answer":
      return "Your mail server didn’t answer. Try again in a few minutes.";
    case "certificate":
      return "Your mail server couldn’t prove it’s the right one, so we didn’t sign in to it.";
    case "broken":
      return "Your mail server gave an answer we couldn’t read. Try again in a few minutes.";
    case "ours":
      return "Something went wrong on our side, so the check stopped. Try again in a minute.";
  }
}

/** Added after "connected" when only sending didn't work. */
export const SENDING_FAILED =
  "Reading works, but signing in to send didn’t. You can load emails now. Check the sending server before you write to candidates.";
