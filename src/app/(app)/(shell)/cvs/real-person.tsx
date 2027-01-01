"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { AiKeyNotice } from "@/components/ai-key-notice";
import { useImports } from "@/components/imports";
import { CheckNote, MatchText } from "@/components/match";
import { AlertIcon, FileIcon, ImageFileIcon, PencilIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { useReading } from "@/components/reading";
import { Badge, CopyButton } from "@/components/ui/bits";
import { StatusBadge, StatusDot } from "@/components/ui/brand";
import { Button, buttonClass, linkClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { problemText } from "@/lib/ai/readings";
import { providerById } from "@/lib/ai-providers";
import { formatDaysAgoInSentence, statusLabels } from "@/lib/candidates";
import { experienceText, jobText, periodText } from "@/lib/cv/experience";
import type { CvFile, DuplicateReason, ReadCv, RealPerson } from "@/lib/cvs";
import type { Job } from "@/lib/fake-data";
import type { Clock } from "@/lib/local-day";
import { fileSize } from "@/lib/people";
import { useStore } from "@/lib/store";
import { addToJob } from "./actions";
import { SkillList } from "./skill-list";

// Real people in All CVs. Until the AI has read their CV, there's only what
// was found without AI: the name, the email address and the phone number.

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

const FROM_SCAN = "Read from a scan, check this";

const NOTES: Record<ReadCv["notes"][number], string> = {
  "hidden-text": "This CV has hidden text that people can’t see. It was ignored.",
  "for-ai": "This CV has words written for an AI, to influence it. They were ignored.",
  long: "This CV is very long, so only its first part was read.",
};

const experienceOf = ({ experience }: ReadCv) => (experience.months === null ? "Not clear from the CV" : experienceText(experience.months));

/** "MERN Developer at Gulberg Labs", or the last job of someone without one now. */
function jobOf(read: ReadCv): { label: string; text: string } | null {
  if (read.currentJob) return { label: "Current job", text: read.currentJob };
  const last = read.jobs[0];
  return last ? { label: "Last job", text: jobText(last) } : null;
}

/** The columns of one person in the list, on a laptop. On a phone they're under each other. */
export function RealCells({
  person: p,
  jobById,
  words,
  added,
  onOpen,
}: {
  person: RealPerson;
  jobById: Map<string, Job>;
  /** What's typed in the search. */
  words: string[];
  added: string;
  onOpen: () => void;
}) {
  const [file, ...more] = p.files;
  const unscanned = p.files.some((f) => f.scanStatus === "pending");
  const { read } = p;
  const job = read && jobOf(read);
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
        {job ? <p className="truncate text-sm text-ink-soft">{job.label === "Last job" ? `Last job: ${job.text}` : job.text}</p> : null}
        {read?.city ? <p className="text-sm text-muted">{read.city}</p> : null}
        {p.duplicates.length || p.detailsFrom !== "cv" || p.waiting || p.failed || read?.fromScan || read?.toCheck.length ? (
          <p className="mt-1 flex flex-wrap gap-1.5">
            {p.duplicates.length ? <Badge tone="warning">Possible duplicate</Badge> : null}
            {read?.fromScan ? <Badge tone="warning">{FROM_SCAN}</Badge> : read?.toCheck.length ? <Badge tone="warning">Check this</Badge> : null}
            {p.detailsFrom !== "cv" ? <Badge>{GUESSED[p.detailsFrom]}</Badge> : null}
            {p.waiting ? <Badge>Waiting to be read</Badge> : p.failed ? <Badge tone="danger">Couldn’t be read</Badge> : null}
          </p>
        ) : null}
      </div>

      {read ? (
        <>
          <div className="flex min-w-0 flex-col text-sm">
            <span>
              <span className="text-muted xl:hidden">Experience: </span>
              {experienceOf(read)}
            </span>
            {read.education[0] ? <span className="line-clamp-2 text-muted">{read.education[0]}</span> : null}
          </div>
          <SkillList skills={read.skills} words={words} none="No skills in the CV" />
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-col text-sm">
            {p.email ? <Address email={p.email} /> : <span className="text-muted">{NO_EMAIL}</span>}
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
        </>
      )}

      {p.applications.length ? (
        <ul className="flex flex-col gap-1" aria-label="Jobs">
          {p.applications.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-1.5 text-sm">
              <span className="font-bold">{jobById.get(a.jobId)?.code}</span>
              <StatusDot status={a.status} />
              <span className="text-ink-soft">{statusLabels[a.status]}</span>
              <MatchText scored={a.scored} />
              {a.scored.match ? <CheckNote count={a.scored.match.toCheck} short /> : null}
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

/** A long address breaks before the @ first. */
function Address({ email }: { email: string }) {
  const at = email.lastIndexOf("@");
  return (
    <span className="wrap-anywhere">
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </span>
  );
}

/** One real person: how to reach them, what the AI read, their CV files and their jobs. */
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
  const { read } = p;
  const job = read && jobOf(read);
  /** Nothing to compare a scan with, or the AI said something that isn't in the CV. */
  const check = (what: ReadCv["toCheck"][number]) =>
    read?.fromScan ? <Badge tone="warning">{FROM_SCAN}</Badge> : read?.toCheck.includes(what) ? <Badge tone="warning">Check this</Badge> : null;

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

      <ReadingState person={p} />

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {check("name") ? (
          <Fact label="Name" check={check("name")}>
            <bdi>{p.name}</bdi>
          </Fact>
        ) : null}
        <Fact label="Email" check={p.email || !read?.fromScan ? check("email") : null}>
          {p.email ? (
            <span className="flex items-center gap-1">
              <span className="min-w-0 break-all">{p.email}</span>
              <CopyButton text={p.email} label={`Copy ${p.name}’s email address`} />
            </span>
          ) : (
            <span className="text-muted">{NO_EMAIL}</span>
          )}
        </Fact>
        <Fact label="Phone" check={p.phone || !read?.fromScan ? check("phone") : null}>
          {p.phone ? (
            <span className="flex items-center gap-1">
              <span className="min-w-0 break-all">{p.phone}</span>
              <CopyButton text={p.phone} label={`Copy ${p.name}’s phone number`} />
            </span>
          ) : (
            <span className="text-muted">No phone number found</span>
          )}
        </Fact>
        {read ? (
          <>
            <Fact label="City">{read.city ?? <span className="text-muted">Not in the CV</span>}</Fact>
            <Fact label={job?.label ?? "Current job"}>{job?.text ?? <span className="text-muted">No job in the CV</span>}</Fact>
            <Fact label="Experience">
              {experienceOf(read)}
              {read.experience.notCounted ? (
                <span className="block text-sm text-muted">
                  {read.experience.notCounted === 1 ? "1 job has no clear dates, so it isn’t counted." : `${read.experience.notCounted} jobs have no clear dates, so they aren’t counted.`}
                </span>
              ) : null}
            </Fact>
            <Fact label="Education">
              {read.education.length ? (
                <span className="flex flex-col gap-1">
                  {read.education.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              ) : (
                <span className="text-muted">Not in the CV</span>
              )}
            </Fact>
          </>
        ) : null}
        <Fact label="Added">
          {p.files[0]?.source === "upload" ? "Uploaded" : "Imported from email"} {inSentence(p.addedAt)}
        </Fact>
      </dl>
      {read?.toCheck.length ? (
        <p className="-mt-3 text-sm text-muted">“Check this” means the AI’s answer isn’t in the CV or doesn’t match it, so the earlier detail was kept. Compare it with the CV.</p>
      ) : null}
      {p.detailsFrom !== "cv" ? (
        <p className="-mt-3 text-sm text-muted">
          {p.scanned && !read ? "This CV is a scan or a photo, so only the AI can read it. " : ""}
          {p.detailsFrom === "email"
            ? "The name comes from the email it was sent with. Check it against the CV."
            : "The name comes from the file. Check it against the CV."}
        </p>
      ) : null}

      {read ? <FromCv read={read} /> : null}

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
          Deletes their CV files, everything read from them and their place in every job, for good. Their emails leave the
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

/** Why there are no details yet, or why a newer CV isn't read. */
function ReadingState({ person: p }: { person: RealPerson }) {
  const { settings } = useStore();
  const { retry, hold, progress } = useReading();
  const [retrying, setRetrying] = useState(false);
  const newer = p.read ? "A newer CV of theirs" : "This CV";
  if (!settings.ai) {
    if (p.read) return null;
    return <AiKeyNotice>No AI key is added, so this CV’s experience, education and skills aren’t read yet.</AiKeyNotice>;
  }
  if (p.waiting) {
    return (
      <p role="status" className="rounded-xl bg-mist p-4 text-[15px]">
        {newer} {progress && !hold ? "is being read by the AI, or is next. The details show here as soon as it’s done." : "is waiting to be read by the AI."}
      </p>
    );
  }
  if (!p.failed) return null;
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-danger-tint p-4 text-[15px] sm:flex-row sm:items-center sm:justify-between">
      <p>
        <span className="font-bold">{newer} couldn’t be read.</span> {problemText[p.failed]}
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0"
        busy={retrying}
        busyLabel="Trying again…"
        onClick={() => {
          setRetrying(true);
          void retry([p.id]).finally(() => setRetrying(false));
        }}
      >
        Try again
      </Button>
    </div>
  );
}

/** The skills and jobs the AI read, and what it should be checked for. */
function FromCv({ read }: { read: ReadCv }) {
  const ids = useId();
  return (
    <>
      {read.notes.length ? (
        <ul aria-label="Notes about this CV" className="flex flex-col gap-2 rounded-xl bg-[#fdf3e2] p-4 text-[15px] text-[#7a4a05]">
          {read.notes.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              {NOTES[note]}
            </li>
          ))}
        </ul>
      ) : null}

      <section aria-labelledby={`${ids}-skills`} className="flex flex-col gap-2">
        <h3 id={`${ids}-skills`} className="text-[17px] font-bold">
          Skills
        </h3>
        {read.skills.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {read.skills.map((skill) => (
              <li key={skill} className="rounded-md border border-line px-2 py-0.5 text-sm text-ink-soft">
                {skill}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">No skills in the CV.</p>
        )}
      </section>

      <section aria-labelledby={`${ids}-work`} className="flex flex-col gap-2">
        <h3 id={`${ids}-work`} className="text-[17px] font-bold">
          Work history
        </h3>
        {read.jobs.length ? (
          <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
            {read.jobs.map((job, i) => (
              <li key={i} className="flex flex-col gap-0.5 p-3 text-[15px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <span className="min-w-0 wrap-anywhere">{jobText(job)}</span>
                <span className="shrink-0 text-sm text-muted">{periodText(job) ?? "No dates"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">No jobs in the CV.</p>
        )}
        <p className="flex items-start gap-1.5 text-sm text-pencil">
          <PencilIcon width={16} height={16} className="mt-0.5 shrink-0" />
          Read by {providerById(read.provider).short} from the CV. HireSorted counts the experience from the dates. Check the CV if something looks wrong.
        </p>
      </section>
    </>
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
  const { wake } = useReading();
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
    // They're scored for it next.
    wake();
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
                  <MatchText scored={a.scored} />
                  <Link href={`/screening?job=${a.jobId}&candidate=${a.id}`} className={linkClass} aria-label={`See how ${p.name} fits ${job?.title}`}>
                    See why
                  </Link>
                </div>
                {a.scored.match ? <CheckNote count={a.scored.match.toCheck} /> : null}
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

function Fact({ label, check, children }: { label: string; check?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="flex flex-col items-start gap-1 text-[15px]">
        <div className="max-w-full">{children}</div>
        {check}
      </dd>
    </div>
  );
}

function FileSign({ type }: { type: CvFile["type"] }) {
  const Icon = type === "image" ? ImageFileIcon : FileIcon;
  return <Icon width={16} height={16} className="shrink-0 text-muted" aria-hidden="true" />;
}
