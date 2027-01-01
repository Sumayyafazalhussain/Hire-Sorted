"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { EditIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { CopyButton, EmptyState, Segmented } from "@/components/ui/bits";
import { Button, ButtonLink, linkClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/fields";
import { useReading } from "@/components/reading";
import { useToast } from "@/components/ui/toast";
import { FieldError } from "@/components/ui/fields";
import { formatDaysAgoInSentence, genericEvidence, yearsRange } from "@/lib/candidates";
import { TODAY, type Job, type JobStatus } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import * as server from "./actions";
import { JobDialog, type JobToSave } from "./job-dialog";

const NO_ANSWER = "We couldn’t reach HireSorted. Check your internet connection and try again.";

/** Runs a server action. No connection counts as a failure like any other. */
async function ask<T extends { error?: string }>(action: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await action();
  } catch (error) {
    // Being sent to log in also arrives as an error. Next.js handles that one.
    unstable_rethrow(error);
    return { error: NO_ANSWER };
  }
}

/** Development only: an invented job from the form, with lines for its new requirements. */
function inventedJob({ id, values }: JobToSave, old: Job | null): Job {
  const before = new Map(old?.requirements.map((r) => [r.id, r]));
  return {
    id,
    code: values.code,
    title: values.title,
    city: values.city,
    status: old?.status ?? "open",
    createdDaysAgo: old?.createdDaysAgo ?? 0,
    experience: { min: values.min, max: values.max },
    description: values.description,
    requirements: values.requirements.map((r) => ({ ...(before.get(r.id) ?? genericEvidence(r.label)), ...r })),
  };
}

export function JobsView() {
  const { invented, jobs, applications, sent, saveJob, setJobStatus, deleteJob } = useStore();
  const { wake, score } = useReading();
  const toast = useToast();
  const [status, setStatus] = useState<JobStatus>("open");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Job | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Job | null>(null);
  const [deleteError, setDeleteError] = useState<string>();
  const [deleting, startDeleting] = useTransition();
  // Two clicks in the same instant both come before `deleting` is set.
  const deleteSent = useRef(false);
  // The job being closed or reopened.
  const [changingId, setChangingId] = useState<string | null>(null);

  // Next.js keeps this page alive after you leave it. Close the dialogs then.
  useLayoutEffect(
    () => () => {
      setDialogOpen(false);
      setToDelete(null);
    },
    [],
  );

  // The title search applies first, so the counts on the tabs match it.
  const q = query.trim().toLowerCase();
  const matching = jobs.filter(
    (job) => !q || job.title.toLowerCase().includes(q) || job.code.toLowerCase().includes(q),
  );
  const shown = matching.filter((job) => job.status === status);
  const counts = {
    open: matching.filter((j) => j.status === "open").length,
    closed: matching.filter((j) => j.status === "closed").length,
  };

  const statsByJob = useMemo(() => {
    const map = new Map<string, Stats>();
    // The database counts for real jobs.
    for (const job of jobs) map.set(job.id, job.counts ?? { ...noStats });
    if (!invented) return map;
    for (const a of applications) {
      const s = map.get(a.jobId);
      if (!s) continue;
      s.total++;
      if (a.status === "new") s.notReviewed++;
      if (a.status === "shortlisted") s.shortlisted++;
    }
    return map;
  }, [invented, jobs, applications]);

  function openDialog(job: Job | null) {
    setEditing(job);
    setDialogOpen(true);
  }

  /** Says so and gives back false if it didn't work. */
  async function applyStatus(job: Job, next: JobStatus) {
    if (invented) {
      setJobStatus(job.id, next);
      return true;
    }
    setChangingId(job.id);
    const result = await ask(() => server.setJobStatus({ id: job.id, status: next }));
    setChangingId(null);
    if (result.error) toast({ message: result.error, problem: true });
    return !result.error;
  }

  async function changeStatus(job: Job, next: JobStatus) {
    if (!(await applyStatus(job, next))) return;
    // People who were added while it was closed are scored now.
    if (next === "open") wake();
    toast({
      message: next === "closed" ? `${job.title} closed.` : `${job.title} reopened.`,
      action: { label: "Undo", onClick: () => void applyStatus(job, job.status) },
    });
  }

  function askToDelete(job: Job | null) {
    if (deleting) return;
    setDeleteError(undefined);
    setToDelete(job);
  }

  function remove(job: Job) {
    if (deleteSent.current) return;
    deleteSent.current = true;
    setDeleteError(undefined);
    startDeleting(async () => {
      try {
        if (invented) deleteJob(job.id);
        else {
          const result = await ask(() => server.deleteJob({ id: job.id }));
          // The question stays open, so they can try again.
          if (result.error) return setDeleteError(result.error);
        }
        setToDelete(null);
        toast({ message: `${job.title} deleted.` });
      } finally {
        deleteSent.current = false;
      }
    });
  }

  async function save(toSave: JobToSave, confirmed?: "now" | "later"): Promise<server.SaveJobResult> {
    const { id, isNew, values } = toSave;
    if (invented) saveJob(inventedJob(toSave, editing));
    else {
      const { min, max, requirements, ...rest } = values;
      const result = await ask<server.SaveJobResult>(() =>
        server.saveJob({
          ...rest,
          id,
          isNew,
          confirmed: confirmed !== undefined,
          min: String(min),
          max: String(max),
          must: requirements.filter((r) => r.kind === "must"),
          nice: requirements.filter((r) => r.kind === "nice"),
        }),
      );
      if (!("saved" in result)) return result;
      // HR has seen how many people this is.
      if (confirmed === "now") void score(id, "again");
      else wake();
    }
    setDialogOpen(false);
    if (isNew) {
      setStatus("open");
      setQuery("");
    }
    toast(
      isNew
        ? { message: `${values.title} added.`, link: { label: "Import CVs", href: "/inbox" } }
        : { message: `${values.title} saved.` },
    );
    return { saved: true };
  }

  const deleteStats = toDelete ? statsByJob.get(toDelete.id) : undefined;
  const emailsAboutIt = toDelete ? sent.filter((s) => s.jobId === toDelete.id).length : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-tight">Jobs</h1>
          <p className="mt-1 text-muted">Each job has its own requirements, and its own ranked list.</p>
        </div>
        <Button onClick={() => openDialog(null)}>
          <PlusIcon width={18} height={18} />
          Add job
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">Status</span>
          <Segmented
            label="Job status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "open", label: "Open", count: counts.open },
              { value: "closed", label: "Closed", count: counts.closed },
            ]}
          />
        </div>
        <SearchField
          label="Title or code"
          placeholder="Search jobs"
          value={query}
          onValueChange={setQuery}
          className="sm:w-72"
        />
      </div>

      <p role="status" className="-mb-2 text-[15px] text-muted">
        {shown.length} {status} {shown.length === 1 ? "job" : "jobs"}
        {q ? ` matching “${query.trim()}”` : ""}.
      </p>

      {shown.length === 0 ? (
        q ? (
          <EmptyState
            title={`No ${status} jobs match “${query.trim()}”.`}
            action={
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            }
          >
            Check the spelling, or search by job code, such as MERN-01.
          </EmptyState>
        ) : status === "closed" ? (
          <EmptyState title="No closed jobs.">
            When you close a job, it moves here. You can reopen it at any time.
          </EmptyState>
        ) : (
          <EmptyState
            title="No open jobs."
            action={<Button onClick={() => openDialog(null)}>Add job</Button>}
          >
            Add a job, then import the CVs for it from your inbox.
          </EmptyState>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              stats={statsByJob.get(job.id) ?? noStats}
              changing={changingId === job.id}
              onEdit={() => openDialog(job)}
              onToggle={() => changeStatus(job, job.status === "open" ? "closed" : "open")}
              onDelete={() => askToDelete(job)}
            />
          ))}
        </ul>
      )}

      <JobDialog
        open={dialogOpen}
        job={editing}
        jobs={jobs}
        onClose={() => setDialogOpen(false)}
        onSave={save}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete ${toDelete?.title ?? "this job"}?`}
        confirmLabel="Delete job"
        danger
        busy={deleting}
        onConfirm={() => toDelete && remove(toDelete)}
        onCancel={() => askToDelete(null)}
      >
        <p>
          {deleteStats?.total
            ? `The job and its requirements are deleted, with the scores and statuses of its ${deleteStats.total} ${
                deleteStats.total === 1 ? "candidate" : "candidates"
              }. Their CVs stay in All CVs.`
            : "The job and its requirements are deleted. It has no candidates yet."}{" "}
          <strong className="text-ink">This can’t be undone.</strong>
        </p>
        {emailsAboutIt ? (
          <p>
            The {emailsAboutIt} {emailsAboutIt === 1 ? "email" : "emails"} you sent about this job stay in Emails.
          </p>
        ) : null}
        {deleteError ? (
          <div role="alert">
            <FieldError>{deleteError}</FieldError>
          </div>
        ) : null}
        {toDelete?.status === "open" ? (
          <p>
            Only want to stop new CVs?{" "}
            <button
              type="button"
              className={linkClass}
              onClick={() => {
                const job = toDelete;
                if (deleting) return;
                askToDelete(null);
                void changeStatus(job, "closed");
              }}
            >
              Close the job instead
            </button>
            . You can reopen it at any time.
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

type Stats = { total: number; notReviewed: number; shortlisted: number };
const noStats: Stats = { total: 0, notReviewed: 0, shortlisted: 0 };

function JobCard({
  job,
  stats,
  changing,
  onEdit,
  onToggle,
  onDelete,
}: {
  job: Job;
  stats: Stats;
  /** It's being closed or reopened right now. */
  changing: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const must = job.requirements.filter((r) => r.kind === "must");
  const nice = job.requirements.filter((r) => r.kind === "nice");
  const closed = job.status === "closed";
  const years = yearsRange(job.experience.min, job.experience.max);

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-4 transition-colors hover:border-line-strong md:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[19px] font-bold leading-snug">
            {closed ? (
              job.title
            ) : (
              <Link
                href={`/screening?job=${job.id}`}
                className="decoration-2 underline-offset-[3px] hover:text-pen hover:underline"
              >
                {job.title}
              </Link>
            )}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-muted">
            <span className="inline-flex min-w-0 items-center gap-0.5">
              <span className="min-w-0 font-bold text-ink">{job.code}</span>
              <CopyButton text={job.code} label={`Copy job code ${job.code}`} />
            </span>
            <span className="min-w-0">{job.city}</span>
            <span>{years}</span>
            <AddedOn job={job} />
          </p>
        </div>
        <div className="flex shrink-0 gap-6 sm:text-right">
          <Figure value={stats.total} label={stats.total === 1 ? "candidate" : "candidates"} />
          <Figure value={stats.notReviewed} label="not reviewed" />
          <Figure value={stats.shortlisted} label="shortlisted" />
        </div>
      </div>

      <div className="flex flex-col gap-2 text-[15px]">
        <Requirements title="Must-haves" items={must.map((r) => r.label)} strong />
        {nice.length ? <Requirements title="Nice-to-haves" items={nice.map((r) => r.label)} /> : null}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
        {closed ? null : (
          <ButtonLink href={`/screening?job=${job.id}`} size="sm">
            Review candidates
          </ButtonLink>
        )}
        <Button variant="secondary" size="sm" onClick={onEdit} aria-label={`Edit ${job.title}`}>
          <EditIcon width={16} height={16} />
          Edit
        </Button>
        <Button variant="quiet" size="sm" onClick={onToggle} busy={changing} className="sm:ml-auto">
          {closed ? "Reopen job" : "Close job"}
        </Button>
        <Button variant="danger" size="sm" onClick={onDelete} aria-label={`Delete ${job.title}`}>
          <TrashIcon width={16} height={16} />
          Delete
        </Button>
      </div>
    </li>
  );
}

const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** "today", "yesterday" or a date, by the clock of the person looking at it. */
function addedInSentence(createdAt: string, now: Date) {
  const added = new Date(createdAt);
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const daysAgo = day(now) - day(added);
  if (daysAgo <= 0) return "today";
  if (daysAgo === 1) return "yesterday";
  return added.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: added.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

const neverChanges = () => () => {};

function AddedOn({ job }: { job: Job }) {
  const { createdAt, createdDaysAgo = 0 } = job;
  // The server doesn't know the person's time zone, so it sends the plain
  // date. The browser turns that into "today" as soon as the page is ready.
  const when = useSyncExternalStore(
    neverChanges,
    () => (createdAt ? addedInSentence(createdAt, new Date()) : formatDaysAgoInSentence(createdDaysAgo, TODAY)),
    () => (createdAt ? fullDate.format(new Date(createdAt)) : formatDaysAgoInSentence(createdDaysAgo, TODAY)),
  );
  return <span>Added {when}</span>;
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <p className="flex flex-col">
      <span className="text-[20px] font-bold leading-tight tabular-nums">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </p>
  );
}

function Requirements({ title, items, strong = false }: { title: string; items: string[]; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-3">
      <span className="w-28 shrink-0 text-sm text-muted">{title}</span>
      <ul className="flex min-w-0 flex-wrap gap-1.5" aria-label={title}>
        {items.map((item) => (
          <li
            key={item}
            className={`max-w-full rounded-md px-2 py-0.5 text-sm ${strong ? "bg-desk font-bold text-ink" : "border border-line text-ink-soft"}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
