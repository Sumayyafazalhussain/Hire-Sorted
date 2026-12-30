"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useState } from "react";
import { EditIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { CopyButton, EmptyState, Segmented } from "@/components/ui/bits";
import { Button, ButtonLink, linkClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgoInSentence } from "@/lib/candidates";
import { TODAY, type Job, type JobStatus } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { JobDialog } from "./job-dialog";

export function JobsView() {
  const { jobs, applications, sent, saveJob, setJobStatus, deleteJob, restoreJob } = useStore();
  const toast = useToast();
  const [status, setStatus] = useState<JobStatus>("open");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Job | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Job | null>(null);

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
    const map = new Map<string, { total: number; fresh: number; shortlisted: number }>();
    for (const a of applications) {
      const s = map.get(a.jobId) ?? { total: 0, fresh: 0, shortlisted: 0 };
      s.total++;
      if (a.status === "new") s.fresh++;
      if (a.status === "shortlisted") s.shortlisted++;
      map.set(a.jobId, s);
    }
    return map;
  }, [applications]);

  function openDialog(job: Job | null) {
    setEditing(job);
    setDialogOpen(true);
  }

  function changeStatus(job: Job, next: JobStatus) {
    setJobStatus(job.id, next);
    toast({
      message: next === "closed" ? `${job.title} closed.` : `${job.title} reopened.`,
      action: { label: "Undo", onClick: () => setJobStatus(job.id, job.status) },
    });
  }

  function remove(job: Job) {
    setToDelete(null);
    const deleted = deleteJob(job.id);
    if (!deleted) return;
    toast({
      message: `${job.title} deleted.`,
      action: { label: "Undo", onClick: () => restoreJob(deleted) },
    });
  }

  const deleteStats = toDelete ? statsByJob.get(toDelete.id) : undefined;
  const deleteSent = toDelete ? sent.filter((s) => s.jobId === toDelete.id).length : 0;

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
              stats={statsByJob.get(job.id) ?? { total: 0, fresh: 0, shortlisted: 0 }}
              onEdit={() => openDialog(job)}
              onToggle={() => changeStatus(job, job.status === "open" ? "closed" : "open")}
              onDelete={() => setToDelete(job)}
            />
          ))}
        </ul>
      )}

      <JobDialog
        open={dialogOpen}
        job={editing}
        nextNumber={jobs.length + 1}
        codesInUse={jobs.map((j) => j.code)}
        onClose={() => setDialogOpen(false)}
        onSave={(job) => {
          const isNew = !editing;
          saveJob(job);
          setDialogOpen(false);
          if (isNew) {
            setStatus("open");
            setQuery("");
          }
          toast(
            isNew
              ? { message: `${job.title} added.`, link: { label: "Import CVs", href: "/inbox" } }
              : { message: `${job.title} saved.` },
          );
        }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete ${toDelete?.title ?? "this job"}?`}
        confirmLabel="Delete job"
        danger
        onConfirm={() => toDelete && remove(toDelete)}
        onCancel={() => setToDelete(null)}
      >
        <p>
          {deleteStats?.total
            ? `The job and its requirements are deleted, with the scores and statuses of its ${deleteStats.total} ${
                deleteStats.total === 1 ? "candidate" : "candidates"
              }. Their CVs stay in All CVs.`
            : "The job and its requirements are deleted. It has no candidates yet."}
        </p>
        {deleteSent ? (
          <p>
            The {deleteSent} {deleteSent === 1 ? "email" : "emails"} you sent about this job stay in Emails.
          </p>
        ) : null}
        {toDelete?.status === "open" ? (
          <p>
            Only want to stop new CVs?{" "}
            <button
              type="button"
              className={linkClass}
              onClick={() => {
                const job = toDelete;
                setToDelete(null);
                changeStatus(job, "closed");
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

function JobCard({
  job,
  stats,
  onEdit,
  onToggle,
  onDelete,
}: {
  job: Job;
  stats: { total: number; fresh: number; shortlisted: number };
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const must = job.requirements.filter((r) => r.kind === "must");
  const nice = job.requirements.filter((r) => r.kind === "nice");
  const closed = job.status === "closed";
  const years =
    job.experience.min === job.experience.max
      ? `${job.experience.min} years`
      : `${job.experience.min} to ${job.experience.max} years`;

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
            <span className="inline-flex items-center gap-0.5">
              <span className="font-bold text-ink">{job.code}</span>
              <CopyButton text={job.code} label={`Copy job code ${job.code}`} />
            </span>
            <span>{job.city}</span>
            <span>{years}</span>
            <span>Added {formatDaysAgoInSentence(job.createdDaysAgo, TODAY)}</span>
          </p>
        </div>
        <div className="flex shrink-0 gap-6 sm:text-right">
          <Figure value={stats.total} label={stats.total === 1 ? "candidate" : "candidates"} />
          <Figure value={stats.fresh} label="not reviewed" />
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
        <Button variant="quiet" size="sm" onClick={onToggle} className="sm:ml-auto">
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
      <ul className="flex flex-wrap gap-1.5" aria-label={title}>
        {items.map((item) => (
          <li
            key={item}
            className={`rounded-md px-2 py-0.5 text-sm ${strong ? "bg-desk font-bold text-ink" : "border border-line text-ink-soft"}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
