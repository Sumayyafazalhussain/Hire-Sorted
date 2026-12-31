"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, FileIcon } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/fields";
import { formatDaysAgo } from "@/lib/candidates";
import { askInbox, type Failed } from "@/lib/inbox-api";
import { useClock } from "@/lib/local-day";
import type { SkippedEmail, SkippedResult } from "@/lib/mail/load-emails";
import { useStore } from "@/lib/store";

/** What the list shows: still reading, or what came back. */
export type SkippedState = "loading" | (Partial<SkippedResult> & Failed);

/**
 * Emails with a file that weren't added, because nothing said it's a CV.
 * They're read live from the mailbox and only shown here. "Add to Inbox"
 * saves just that one.
 */
export function SkippedDialog({ state, onClose }: { state: SkippedState | null; onClose: () => void }) {
  return (
    <Dialog
      open={state !== null}
      onClose={onClose}
      title="Emails with files that weren’t added"
      description="Nothing in them says the file is a CV. They’re shown from your mailbox and aren’t saved."
    >
      {state === null ? null : state === "loading" ? (
        <p role="status" className="flex items-center gap-3 py-6 text-muted">
          <Spinner />
          Reading your mailbox. This can take a minute.
        </p>
      ) : state.emails ? (
        <SkippedList emails={state.emails} more={state.more ?? false} unreadable={state.unreadable ?? 0} />
      ) : (
        <div role="alert" className="py-2">
          <FieldError>{state.error}</FieldError>
        </div>
      )}
    </Dialog>
  );
}

function SkippedList({ emails, more, unreadable }: SkippedResult) {
  if (emails.length === 0 && !more && unreadable === 0) {
    return <p className="py-2 text-muted">There are none now. Every email with a file is in the Inbox or was deleted there.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-line-soft rounded-xl border border-line">
        {emails.map((email) => (
          <SkippedRow key={email.fingerprint} email={email} />
        ))}
      </ul>
      {more ? <p className="text-sm text-muted">There may be more. The newest are shown.</p> : null}
      {unreadable ? (
        <p className="text-sm text-muted">
          {unreadable === 1 ? "1 email" : `${unreadable} emails`} couldn’t be read at all. Look for{" "}
          {unreadable === 1 ? "it" : "them"} in your mailbox.
        </p>
      ) : null}
    </div>
  );
}

function SkippedRow({ email }: { email: SkippedEmail }) {
  const { today } = useStore();
  const clock = useClock(today.toISOString());
  const router = useRouter();
  const [state, setState] = useState<"idle" | "adding" | "added">("idle");
  const [error, setError] = useState<string>();
  const sender = email.from.name || email.from.email || "Unknown sender";

  async function add() {
    setState("adding");
    setError(undefined);
    const result = await askInbox<{ added: true }>("add", {
      uid: email.uid,
      uidValidity: email.uidValidity,
      fingerprint: email.fingerprint,
    });
    setState(result.added ? "added" : "idle");
    setError(result.added ? undefined : result.error);
    if (result.added) router.refresh();
  }

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex min-w-0 items-baseline justify-between gap-3 sm:justify-start">
          <bdi className="min-w-0 truncate font-bold">{sender}</bdi>
          <span className="shrink-0 text-sm tabular-nums text-muted">
            {formatDaysAgo(clock.daysAgo(email.receivedAt), clock.today)}
          </span>
        </p>
        <p dir="auto" className="wrap-anywhere text-[15px] text-ink-soft">
          {email.subject || "(No subject)"}
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {email.files.map((name, i) => (
            <li
              key={i}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-[13px] text-ink-soft"
            >
              <FileIcon width={14} height={14} className="shrink-0" />
              <bdi className="truncate">{name}</bdi>
            </li>
          ))}
        </ul>
        <div role="alert" className="empty:hidden">
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      </div>
      {state === "added" ? (
        <p role="status" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 text-[15px] text-status-hired">
          <CheckIcon width={16} height={16} />
          Added
        </p>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          className="shrink-0 self-start sm:self-center"
          busy={state === "adding"}
          busyLabel="Adding…"
          onClick={add}
          aria-label={`Add to Inbox: ${sender}, ${email.subject}`}
        >
          Add to Inbox
        </Button>
      )}
    </li>
  );
}
