// Development only. Puts the invented sample emails into a test Gmail inbox,
// so there's something to load. The app never uses this file.
//
//   node scripts/add-sample-emails.mjs you@gmail.com "E:\ai-screening-test\samples\emails"
//
// It asks for the app password while it runs, doesn't show it, and never
// saves it. Running it twice adds nothing twice.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { ImapFlow } from "imapflow";

const HOST = "imap.gmail.com";
const [address = "", folder = ""] = process.argv.slice(2);

function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || !folder) {
  stop('Type it like this:\n  node scripts/add-sample-emails.mjs you@gmail.com "E:\\ai-screening-test\\samples\\emails"');
}
// Without a real terminal, the password would show on the screen or in a log.
if (!process.stdin.isTTY || !process.stdout.isTTY) stop("Run this in your own terminal window, so the app password stays hidden.");

/** Reads a line without showing it. */
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    let typed = "";
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk) => {
      for (const key of chunk) {
        if (key === "\u0003") {
          stdin.setRawMode(false);
          stop("Stopped. Nothing was added.");
        }
        if (key === "\r" || key === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return resolve(typed);
        }
        if (key === "\u007f" || key === "\b") typed = typed.slice(0, -1);
        else if (key >= " ") typed += key;
      }
    };
    stdin.on("data", onData);
  });
}

/** One line from the top of an email, such as its date. */
function header(source, name) {
  const top = source.toString("latin1").split(/\r?\n\r?\n/, 1)[0].replace(/\r?\n[ \t]+/g, " ");
  return new RegExp(`^${name}:\\s*(.+)$`, "im").exec(top)?.[1].trim() ?? "";
}

let files = [];
try {
  files = (await readdir(folder)).filter((name) => name.toLowerCase().endsWith(".eml")).sort();
} catch {
  stop(`This folder can't be opened: ${folder}`);
}
if (files.length === 0) stop(`There are no .eml files in ${folder}`);

const emails = [];
for (const name of files) {
  const source = await readFile(path.join(folder, name));
  const id = header(source, "Message-ID");
  const date = new Date(header(source, "Date"));
  if (!id || Number.isNaN(date.getTime())) stop(`${name} has no Message-ID or date, so it could be added twice. Nothing was added.`);
  emails.push({ name, id, date, source });
}

const lines = createInterface({ input: process.stdin, output: process.stdout });
const yes = await lines.question(`This adds ${emails.length} invented emails to the inbox of ${address}. Use a test inbox only. Go on? (y/n) `);
lines.close();
if (!/^y(es)?$/i.test(yes.trim())) stop("Stopped. Nothing was added.");

const password = (await askHidden("App password (it stays hidden): ")).replace(/\s/g, "");
if (!password) stop("No password was typed. Nothing was added.");

const client = new ImapFlow({
  host: HOST,
  port: 993,
  secure: true,
  auth: { user: address, pass: password },
  logger: false,
  emitLogs: false,
  disableAutoIdle: true,
});
client.on("error", () => {});

let added = 0;
let there = 0;
try {
  await client.connect();
  await client.mailboxOpen("INBOX");
  for (const email of emails) {
    const found = await client.search({ header: { "message-id": email.id } }, { uid: true });
    if (!found) throw new Error("search failed");
    if (found.length > 0) {
      there++;
      continue;
    }
    // No marks, so it shows as unread, with its own date.
    await client.append("INBOX", email.source, [], email.date);
    added++;
    process.stdout.write(`\rAdded ${added} of ${emails.length}`);
  }
  await client.logout();
} catch (error) {
  // Only our own words. The error itself could repeat what was sent.
  stop(
    error?.authenticationFailed
      ? "Gmail didn't accept this address and app password. Nothing was added."
      : `The connection to Gmail stopped after ${added} emails. Run this again to add the rest.`,
  );
}
console.log(`\nDone. ${added} added${there ? `, ${there} were already there` : ""}.`);
