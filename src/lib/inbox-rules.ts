// The rules for the "Connect your inbox" form. The form uses them to help
// while typing, and the server checks them again.

import { checkEmail } from "./validation";

export type InboxForm = { email: string; password: string; host: string; smtpHost: string; smtpPort: string };
export type InboxFormErrors = Partial<Record<keyof InboxForm, string>>;

export const GMAIL: Pick<InboxForm, "host" | "smtpHost" | "smtpPort"> = {
  host: "imap.gmail.com",
  smtpHost: "smtp.gmail.com",
  smtpPort: "465",
};

/** Most providers send from smtp.<name> when they receive at imap.<name>. */
export const sendingHostFor = (host: string) => host.trim().toLowerCase().replace(/^imap\./, "smtp.");

/** Microsoft stopped accepting app passwords, so connecting can't work. */
export const isMicrosoft = (form: Pick<InboxForm, "email" | "host">) =>
  /@(?:outlook|hotmail|live|msn)\.[a-z.]+$/i.test(form.email.trim()) || /(?:^|\.)(?:office365|outlook)\.com$/i.test(form.host.trim());

const MICROSOFT = "Outlook and Microsoft 365 don’t accept app passwords any more, so this inbox can’t be connected yet.";
const SERVER_NAME = "Enter a public server name, such as imap.gmail.com.";
const nameLike = (host: string) => /^(?=.*\p{L})[^\s/:@]+\.[^\s/:@]+$/u.test(host) && host.length <= 253;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function checkInboxForm(input: unknown): { values: InboxForm; errors: InboxFormErrors | null } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const values: InboxForm = {
    email: text(raw.email).trim(),
    password: text(raw.password).trim(),
    host: text(raw.host).trim().toLowerCase(),
    smtpHost: text(raw.smtpHost).trim().toLowerCase(),
    smtpPort: text(raw.smtpPort).trim(),
  };
  const errors: InboxFormErrors = {};
  const email = checkEmail(values.email) ?? (values.email.length > 254 ? "This address is too long." : undefined);
  if (email) errors.email = email;
  if (!values.password) errors.password = "Enter the app password for this inbox.";
  else if (values.password.length > 200) errors.password = "This is too long for an app password.";
  if (!values.host) errors.host = "Enter the server for reading, such as imap.gmail.com.";
  else if (!nameLike(values.host)) errors.host = SERVER_NAME;
  if (!values.smtpHost) errors.smtpHost = "Enter the server for sending, such as smtp.gmail.com.";
  else if (!nameLike(values.smtpHost)) errors.smtpHost = SERVER_NAME.replace("imap", "smtp");
  if (values.smtpPort !== "465" && values.smtpPort !== "587") errors.smtpPort = "Choose 465 or 587.";
  if (!errors.email && !errors.host && isMicrosoft(values)) errors.email = MICROSOFT;
  return { values, errors: Object.keys(errors).length ? errors : null };
}
