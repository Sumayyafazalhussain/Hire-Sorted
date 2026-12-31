"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { useImports } from "@/components/imports";
import { AlertIcon, FileIcon, ImageFileIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { Badge, CopyButton } from "@/components/ui/bits";
import { StatusBadge, StatusDot } from "@/components/ui/brand";
import { Button, buttonClass, linkClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgoInSentence, statusLabels } from "@/lib/candidates";
import type { CvFile, DuplicateReason, RealPerson } from "@/lib/cvs";
import type { Job } from "@/lib/fake-data";
import type { Clock } from "@/lib/local-day";
import { fileSize } from "@/lib/people";
import { useStore } from "@/lib/store";
import { addToJob } from "./actions";

// Real people in All CVs. What's shown comes from the CV's own text, found
// without AI: the name, the email address and the phone number. The rest
// comes with AI screening.

export const NO_EMAIL = "No email address found";

/** Said wherever the name and address didn't come from the CV itself. */
const GUESSED = {
  email: "From the email",
  file: "From the file name",
};

const SAME: Record<DuplicateReason, string> = {
  email: "The same email address, but another name.",
  phone: "The same name and phone number, but another email address.",
  file: "The same CV file, but other details.",
};

/** The columns of one person in the list, on a laptop. On a phone they're under each other. */
export function RealCells({ person: p, jobById, added, onOpen }: { person: RealPerson; jobById: Map<string, Job>; added: string; onOpen: () => void }) {
  const [file, ...more] = p.files;
  const unscanned = p.files.some((f) => f.scanStatus === "pending");
  return (
    <>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          {/* The whole row opens the person; the name is the button for keyboards and screen readers. */}
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 truncate text-left font-bold decoration-2 underline-offset-[3px] after:absolute after:inset-0 hover:text-pen hover:underline"
          >
            <bdi>{p.name}</bdi>
          </button>
          <span className="shrink-0 text-sm text-muted xl:hidden">{added}</span>
        </div>
        {p.duplicates.length || p.detailsFrom !== "cv" ? (
          <p className="mt-1 flex flex-wrap gap-1.5">
            {p.duplicates.length ? <Badge tone="warning">Possible duplicate</Badge> : null}
            {p.detailsFrom !== "cv" ? <Badge>{GUESSED[p.detailsFrom]}</Badge> : null}
          </p>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col text-sm">
        {p.email ? (
          // A long address breaks before the @ first.
          <span className="wrap-anywhere">
            {p.email.slice(0, p.email.lastIndexOf("@"))}
            <wbr />
            {p.email.slice(p.email.lastIndexOf("@"))}
          </span>
        ) : (
          <span className="text-muted">{NO_EMAIL}</span>
        )}
        {p.phone ? <span className="text-muted">{p.phone}</span> : null}
      </div>

      <div className="flex min-w-0 flex-col items-start gap-1 text-sm">
        {file ? (
          <span className="flex max-w-full items-center gap-1.5">
            <FileSign type={file.type} />
            <bdi className="truncate">{file.name}</bdi>
          </span>
        ) : (
          <span className="text-muted">No CV file</span>
        )}
        <span className="flex flex-wrap items-center gap-1.5 text-muted">
          {more.length ? <span>and {more.length} more</span> : null}
          {unscanned ? <Badge>Not scanned yet</Badge> : null}
        </span>
      </div>

      {p.applications.length ? (
        <ul className="flex flex-col gap-1" aria-label="Jobs">
          {p.applications.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-1.5 text-sm">
              <span className="font-bold">{jobById.get(a.jobId)?.code}</span>
              <StatusDot status={a.status} />
              <span className="text-ink-soft">{statusLabels[a.status]}</span>
              <span className="text-muted">Not scored yet</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-sm text-muted">Not in a job yet</span>
      )}

      <span className="hidden text-sm text-muted xl:block">{added}</span>
    </>
  );
}

/** One real person: how to reach them, their CV files and their jobs. */
export function RealPersonDialog({
  person,
  clock,
  onClose,
  onOpenOther,
  onDelete,
}: {
  person: RealPerson | undefined;
  clock: Clock;
  onClose: () => void;
  onOpenOther: (id: string) => void;
  onDelete: (person: RealPerson) => void;
}) {
  return (
    <Dialog open={Boolean(person)} onClose={onClose} wide title={person?.name ?? ""} description={person ? (person.email ?? NO_EMAIL) : undefined}>
      {person ? <Body key={person.id} person={person} clock={clock} onOpenOther={onOpenOther} onDelete={onDelete} /> : null}
    </Dialog>
  );
}

function Body({ person: p, clock, onOpenOther, onDelete }: { person: RealPerson; clock: Clock; onOpenOther: (id: string) => void; onDelete: (person: RealPerson) => void }) {
  const ids = useId();
  const { canImport } = useImports();
  const inSentence = (iso: string) => formatDaysAgoInSentence(clock.daysAgo(iso), clock.today);

  return (
    <div className="flex flex-col gap-7">
      {p.duplicates.length ? (
        <section aria-labelledby={`${ids}-same`} className="flex flex-col gap-3 rounded-xl bg-[#fdf3e2] p-4 text-[15px]">
          <h3 id={`${ids}-same`} className="flex items-center gap-2 font-bold text-[#7a4a05]">
            <AlertIcon width={18} height={18} className="shrink-0" />
            Possible duplicate
          </h3>
          <ul className="flex flex-col gap-3">
            {p.duplicates.map((d) => (
              <li key={d.id} className="flex flex-col items-start gap-1">
                <span className="wrap-anywhere">
                  <button type="button" onClick={() => onOpenOther(d.id)} className={linkClass}>
                    <bdi>{d.name}</bdi>
                  </button>{" "}
                  ({d.email ?? NO_EMAIL})
                </span>
                <span className="text-sm text-ink-soft">{SAME[d.reason]}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft">HireSorted never joins people by itself. Comparing and joining them is coming later.</p>
        </section>
      ) : null}

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Fact label="Email">
          {p.email ? (
            <span className="flex items-center gap-1">
              <span className="min-w-0 break-all">{p.email}</span>
              <CopyButton text={p.email} label={`Copy ${p.name}’s email address`} />
            </span>
          ) : (
            <span className="text-muted">{NO_EMAIL}</span>
          )}
        </Fact>
        <Fact label="Phone">
          {p.phone ? (
            <span className="flex items-center gap-1">
              <span className="min-w-0 break-all">{p.phone}</span>
              <CopyButton text={p.phone} label={`Copy ${p.name}’s phone number`} />
            </span>
          ) : (
            <span className="text-muted">No phone number found</span>
          )}
        </Fact>
        <Fact label="Added">
          {p.files[0]?.source === "upload" ? "Uploaded" : "Imported from email"} {inSentence(p.addedAt)}
        </Fact>
        <Fact label="Experience, education and skills">
          <span className="text-muted">Not read yet. The AI reads them in AI screening.</span>
        </Fact>
      </dl>
      {p.detailsFrom !== "cv" ? (
        <p className="-mt-3 text-sm text-muted">
          {p.scanned ? "This CV is a scan or a photo, so its text can’t be read yet. " : ""}
          {p.detailsFrom === "email"
            ? "The name and address come from the email it was sent with. Check them against the CV."
            : "The name comes from the file. Check it against the CV."}
        </p>
      ) : null}

      <section aria-labelledby={`${ids}-files`} className="flex flex-col gap-3">
        <h3 id={`${ids}-files`} className="text-[17px] font-bold">
          CV files
        </h3>
        {p.files.length ? (
          <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
            {p.files.map((f) => (
              <FileRow key={f.id} file={f} added={inSentence(f.addedAt)} locked={f.scanStatus === "pending" && !canImport} />
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">No files are kept for this person.</p>
        )}
        <p className="text-sm text-muted">Files are stored privately. Each one opens through a link that stops working after 5 minutes.</p>
      </section>

      <Jobs person={p} />

      <section aria-labelledby={`${ids}-delete`} className="flex flex-col items-start gap-2 border-t border-line-soft pt-5">
        <h3 id={`${ids}-delete`} className="text-[17px] font-bold">
          Delete candidate
        </h3>
        <p className="text-[15px] text-muted">
          Deletes their CV files, the text read from them and their place in every job, for good. Their emails leave the
          Inbox here too. The originals stay in your own mailbox.
        </p>
        <Button variant="danger" size="sm" onClick={() => onDelete(p)}>
          <TrashIcon width={16} height={16} />
          Delete candidate
        </Button>
      </section>
    </div>
  );
}

function FileRow({ file: f, added, locked }: { file: CvFile; added: string; locked: boolean }) {
  const canOpen = f.scanStatus !== "infected" && !locked;
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5">
          <FileSign type={f.type} />
          <bdi className="min-w-0 truncate font-bold">{f.name}</bdi>
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span>
            {fileSize(f.size)}, {f.source === "upload" ? "uploaded" : "from email"} {added}
          </span>
          {f.scanned ? <Badge>Scan or photo</Badge> : null}
          {f.scanStatus === "pending" ? <Badge>Not scanned yet</Badge> : f.scanStatus === "infected" ? <Badge tone="danger">Unsafe. Deleted</Badge> : null}
        </div>
        {locked ? <p className="mt-1 text-sm text-muted">Locked until a virus scanner is connected.</p> : null}
      </div>
      {canOpen ? (
        // A plain link: each click asks the server for a new short-lived one.
        <a
          href={`/api/cv/file/${f.id}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${f.type === "word" ? "Download" : "Open"} ${f.name}`}
          className={`${buttonClass({ variant: "secondary", size: "sm" })} shrink-0 self-start sm:self-center`}
        >
          {f.type === "word" ? "Download" : "Open"}
        </a>
      ) : null}
    </li>
  );
}

function Jobs({ person: p }: { person: RealPerson }) {
  const { jobs } = useStore();
  const toast = useToast();
  const ids = useId();
  const errorId = useId();
  const [jobId, setJobId] = useState("");
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const sent = useRef(false);

  const inJobs = new Set(p.applications.map((a) => a.jobId));
  const openJobs = jobs.filter((j) => j.status === "open");
  const canJoin = openJobs.filter((j) => !inJobs.has(j.id));

  async function add() {
    if (sent.current) return;
    if (!jobId) return setError("Choose the job to add them to.");
    sent.current = true;
    setAdding(true);
    setError(undefined);
    const title = jobs.find((j) => j.id === jobId)?.title;
    const result = await addToJob({ person: p.id, job: jobId }).catch(() => ({ done: false, error: "We couldn’t reach HireSorted. Check your internet connection and try again." }));
    sent.current = false;
    setAdding(false);
    if (!result.done) return setError(result.error);
    setJobId("");
    toast({ message: `${p.name} added to ${title}.` });
  }

  return (
    <section aria-labelledby={`${ids}-jobs`} className="flex flex-col gap-3">
      <h3 id={`${ids}-jobs`} className="text-[17px] font-bold">
        Jobs
      </h3>
      {p.applications.length ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {p.applications.map((a) => {
            const job = jobs.find((j) => j.id === a.jobId);
            return (
              <li key={a.id} className="flex flex-col gap-1 p-3">
                <p className="font-bold">
                  {job?.title} <span className="font-normal text-muted">({job?.code})</span>
                  {job?.status === "closed" ? <span className="ml-2 text-sm font-normal text-muted">Closed</span> : null}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <StatusBadge status={a.status} />
                  Not scored yet
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[15px] text-muted">Not in any job yet.</p>
      )}
      {canJoin.length ? (
        <div className="flex flex-col gap-2 rounded-xl bg-mist p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <SelectField
              label="Add to a job"
              value={jobId}
              onChange={(e) => {
                setJobId(e.target.value);
                setError(undefined);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="flex-1"
            >
              <option value="" disabled>
                Choose a job
              </option>
              {canJoin.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.code})
                </option>
              ))}
            </SelectField>
            <Button variant="secondary" onClick={() => void add()} busy={adding}>
              <PlusIcon width={18} height={18} />
              Add to job
            </Button>
          </div>
          <div role="alert" className="empty:hidden">
            {error ? <FieldError id={errorId}>{error}</FieldError> : null}
          </div>
        </div>
      ) : openJobs.length === 0 ? (
        <p className="text-sm text-muted">
          There are no open jobs.{" "}
          <Link href="/jobs" className={linkClass}>
            Add a job
          </Link>{" "}
          to add them to it.
        </p>
      ) : (
        <p className="text-sm text-muted">They are already in every open job.</p>
      )}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-[15px]">{children}</dd>
    </div>
  );
}

function FileSign({ type }: { type: CvFile["type"] }) {
  const Icon = type === "image" ? ImageFileIcon : FileIcon;
  return <Icon width={16} height={16} className="shrink-0 text-muted" aria-hidden="true" />;
}
