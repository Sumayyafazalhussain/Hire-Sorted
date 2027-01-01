"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { useImports } from "@/components/imports";
import { AlertIcon, CheckIcon, CloseIcon } from "@/components/icons";
import { ProgressBar } from "@/components/ui/bits";
import { Button, ButtonLink, linkClass } from "@/components/ui/button";
import { endingOf, type ShownImport } from "@/lib/cv/import-runner";
import { HOLD_TEXT } from "@/lib/cv/imports";
import { problemText } from "@/lib/cv/outcomes";
import { useStore } from "@/lib/store";

/** Says why Import and Upload are off in the live app. */
export function NoScannerNote() {
  return (
    <div role="note" className="flex gap-3 rounded-2xl border border-line bg-paper p-4 text-[15px] md:p-5">
      <AlertIcon className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <p>
        Importing and uploading CVs are switched off until a virus scanner is connected. CVs come from strangers, so each
        file is scanned before anyone opens it.
      </p>
    </div>
  );
}

/** Every import and upload that's going on, with Cancel, and how the last ones ended. */
export function ImportPanel() {
  const { imports, hold, offline, removed, dismissRemoved } = useImports();
  if (imports.length === 0 && removed === 0) return null;
  // Everything waits for the same thing, so that's said once.
  const firstRunning = imports.find((i) => !i.over)?.id;
  return (
    <div className="flex flex-col gap-3">
      {removed ? (
        <Box label="Unfinished uploads" onClose={dismissRemoved}>
          <p className="pr-10 text-[15px]">
            {removed === 1 ? "1 upload wasn’t" : `${removed} uploads weren’t`} finished within a day, so{" "}
            {removed === 1 ? "that file was" : "those files were"} removed. Upload {removed === 1 ? "it" : "them"} again if
            you still need {removed === 1 ? "it" : "them"}.
          </p>
        </Box>
      ) : null}
      {imports.map((i) =>
        i.over ? <Result key={i.id} done={i} /> : <Running key={i.id} running={i} hold={i.id === firstRunning ? hold : null} offline={i.id === firstRunning ? offline : null} />,
      )}
    </div>
  );
}

function Box({ label, onClose, children }: { label: string; onClose?: () => void; children: ReactNode }) {
  return (
    <section aria-label={label} className="toast-in relative flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 md:p-5">
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label={`Dismiss: ${label}`}
          className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-lg text-muted hover:bg-desk hover:text-ink"
        >
          <CloseIcon width={18} height={18} />
        </button>
      ) : null}
      {children}
    </section>
  );
}

function useJobTitle(jobId: string | null) {
  return useStore().jobs.find((j) => j.id === jobId)?.title;
}

function Running({ running: i, hold, offline }: { running: ShownImport; hold: keyof typeof HOLD_TEXT | null; offline: string | null }) {
  const { cancel, tryNow } = useImports();
  const title = useJobTitle(i.jobId);
  const inbox = i.source === "inbox";
  const into = title ? ` into ${title}` : inbox ? "" : " into All CVs";
  const done = i.finished + i.stopped;
  // Sending a file is half of the work, and checking it the other half.
  const arrived = Math.max(i.total - i.uploading, i.sending?.sent ?? 0);
  const value = inbox ? done / i.total : (arrived + done) / (2 * i.total);

  return (
    <Box label={inbox ? "Import" : "Upload"}>
      <ProgressBar
        value={Math.min(100, value * 100)}
        label={inbox ? `Importing ${done} of ${i.total} ${i.total === 1 ? "email" : "emails"}${into}…` : `Uploading ${done} of ${i.total} ${i.total === 1 ? "file" : "files"}${into}…`}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div role="status" className="flex min-w-0 flex-col gap-1 text-[15px] text-muted">
          {i.stopping ? (
            <p>Stopping. The CVs being read right now are finished first.</p>
          ) : offline ? (
            <p className="text-danger">{offline}</p>
          ) : hold ? (
            <p className="text-ink">
              {HOLD_TEXT[hold]}{" "}
              {hold === "password" ? (
                <Link href="/settings?section=email" className={linkClass}>
                  Open Settings
                </Link>
              ) : null}
            </p>
          ) : i.sending?.active ? (
            <p>
              Keep HireSorted open until every file is sent. {i.sending.sent} of {i.sending.total} sent.
            </p>
          ) : (
            <p>You can keep working. If you close HireSorted, the rest waits, and goes on when someone from your company opens it again.</p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {hold && !i.stopping ? (
            <Button variant="secondary" size="sm" onClick={tryNow}>
              Try again now
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" busy={i.stopping} busyLabel="Stopping…" onClick={() => void cancel(i.id)}>
            Cancel
          </Button>
        </div>
      </div>
    </Box>
  );
}

const and = (names: string[]) =>
  names.length <= 3
    ? names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : (names[0] ?? "")
    : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;

const SHOWN_PROBLEMS = 6;

function Result({ done: i }: { done: ShownImport }) {
  const { dismiss } = useImports();
  const { ai } = useStore().settings;
  const title = useJobTitle(i.jobId);
  const listId = useId();
  const inbox = i.source === "inbox";
  const { counts } = i;
  const saved = (counts.imported ?? 0) + (counts.merged ?? 0);
  const one = (n: number, single: string, many: string) => (n === 1 ? single : many.replace("#", String(n)));

  const ending = endingOf(i);

  const lines = [
    ending === "failed" || ending === "nothing" ? "No CVs were saved." : null,
    i.newPeople ? `${i.newPeople} new ${i.newPeople === 1 ? "person" : "people"}${title ? ", with the status New" : " in All CVs"}.` : null,
    i.newPeople && ai ? `The AI reads ${i.newPeople === 1 ? "this CV" : "these CVs"} next${title ? ", then scores them" : ""}.` : null,
    i.joined.length ? `${and(i.joined)} ${i.joined.length === 1 ? "has" : "have"} another CV now. ${i.joined.length === 1 ? "Kept as one person" : "Each is kept as one person"}, with every CV.` : null,
    counts["same-file"] ? one(counts["same-file"], "1 file was already in All CVs, so it isn’t kept twice.", "# files were already in All CVs, so they aren’t kept twice.") : null,
    counts["not-cv"] ? one(counts["not-cv"], "1 email or file has nothing that looks like a CV.", "# emails or files have nothing that looks like a CV.") : null,
    counts.gone ? one(counts.gone, "1 email isn’t in your mailbox any more, so its CV can’t be downloaded.", "# emails aren’t in your mailbox any more, so their CVs can’t be downloaded.") : null,
    counts.failed
      ? inbox
        ? one(counts.failed, "1 email didn’t work after 3 tries. It’s still in the list, so you can import it again.", "# emails didn’t work after 3 tries. They’re still in the list, so you can import them again.")
        : one(counts.failed, "1 file didn’t work after 3 tries. Upload it again.", "# files didn’t work after 3 tries. Upload them again.")
      : null,
    i.uploading ? one(i.uploading, "1 file didn’t arrive. Check your internet connection and upload it again.", "# files didn’t arrive. Check your internet connection and upload them again.") : null,
    i.stopped ? (inbox ? one(i.stopped, "1 email wasn’t imported.", "# emails weren’t imported.") : one(i.stopped, "1 file wasn’t uploaded.", "# files weren’t uploaded.")) : null,
  ].filter((line) => line !== null);

  const name = `${inbox ? "Import" : "Upload"} ${ending === "stopped" ? "stopped" : ending === "failed" ? "didn’t work" : "finished"}${title ? `: ${title}` : ""}`;
  return (
    <Box label={name} onClose={() => dismiss(i.id)}>
      <div role="status" className="flex flex-col gap-3">
        <h2 className="flex items-start gap-2 pr-10 text-[19px] font-bold leading-snug">
          {saved || i.cancelled ? <CheckIcon className="mt-0.5 shrink-0 text-status-hired" /> : <AlertIcon className={`mt-0.5 shrink-0 ${ending === "failed" ? "text-danger" : "text-muted"}`} />}
          <span className="min-w-0 wrap-anywhere">{name}</span>
        </h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px]">
          {lines.map((line) => (
            <li key={line} className="wrap-anywhere">
              {line}
            </li>
          ))}
        </ul>
        {i.problems.length ? (
          <div className="flex flex-col gap-1.5 text-[15px]">
            <p id={listId} className="font-bold">
              {i.problems.length === 1 ? "1 file wasn’t kept" : `${i.problems.length} files weren’t kept`}
            </p>
            <ul aria-labelledby={listId} className="flex flex-col gap-1.5">
              {i.problems.slice(0, SHOWN_PROBLEMS).map((file, n) => (
                <li key={n} className="flex flex-col">
                  <bdi className="wrap-anywhere">{file.name}</bdi>
                  <span className="text-sm text-muted">{problemText(file)}</span>
                </li>
              ))}
              {i.problems.length > SHOWN_PROBLEMS ? <li className="text-sm text-muted">And {i.problems.length - SHOWN_PROBLEMS} more.</li> : null}
            </ul>
          </div>
        ) : null}
      </div>
      {saved ? (
        <ButtonLink href={title ? `/cvs?job=${i.jobId}` : "/cvs"} variant="secondary" className="self-start">
          See the CVs
        </ButtonLink>
      ) : null}
    </Box>
  );
}
