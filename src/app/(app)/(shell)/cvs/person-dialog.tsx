"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { FileIcon, ImageFileIcon, PencilIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { Badge, CopyButton, Segmented } from "@/components/ui/bits";
import { Score, StatusBadge } from "@/components/ui/brand";
import { Button, ButtonLink, linkClass } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { evidenceFor, formatDaysAgoInSentence, yearsText } from "@/lib/candidates";
import { TODAY } from "@/lib/fake-data";
import type { Person } from "@/lib/people";
import { useStore } from "@/lib/store";

type View = "details" | "cv";

/** One person from All CVs: what the AI read, their jobs, and the CV itself. */
export function PersonDialog({ person, onClose }: { person: Person | undefined; onClose: () => void }) {
  return (
    <Dialog
      open={Boolean(person)}
      onClose={onClose}
      wide
      title={person?.name ?? ""}
      description={person ? `${person.currentRole}, ${person.city}` : undefined}
    >
      {person ? <PersonBody key={person.email} person={person} onClose={onClose} /> : null}
    </Dialog>
  );
}

function PersonBody({ person: p, onClose }: { person: Person; onClose: () => void }) {
  const [view, setView] = useState<View>("details");
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Show"
        value={view}
        onChange={setView}
        options={[
          { value: "details", label: "Details" },
          { value: "cv", label: "CV" },
        ]}
      />
      {view === "details" ? <Details person={p} onClose={onClose} /> : <CvText person={p} />}
    </div>
  );
}

function Details({ person: p, onClose }: { person: Person; onClose: () => void }) {
  const { jobs, addToJob, deletePerson, restorePerson } = useStore();
  const toast = useToast();
  const [jobId, setJobId] = useState("");
  const [jobError, setJobError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const errorId = useId();
  const ids = useId();

  const inJobs = new Set(p.applications.map((a) => a.jobId));
  const canJoin = jobs.filter((j) => j.status === "open" && !inJobs.has(j.id));
  const openJobs = jobs.filter((j) => j.status === "open");
  const fileText = p.profile.file.source === "upload" ? "Uploaded" : "Imported from email";

  function add() {
    if (!jobId) {
      setJobError("Choose the job to add them to.");
      return;
    }
    const job = jobs.find((j) => j.id === jobId);
    const application = addToJob(p.email, jobId);
    setJobId("");
    if (job && application) {
      toast({
        message: `${p.name} added to ${job.title}. Their CV is scored against it.`,
        link: { label: "Review", href: `/screening?job=${job.id}&candidate=${application.id}` },
      });
    }
  }

  function remove() {
    const snapshot = deletePerson(p.email);
    setConfirmDelete(false);
    onClose();
    toast({
      message: `${p.name} deleted.`,
      action: { label: "Undo", onClick: () => restorePerson(p.email, snapshot) },
    });
  }

  return (
    <div className="flex flex-col gap-7">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Fact label="Email">
          <span className="flex items-center gap-1">
            <span className="min-w-0 break-all">{p.email}</span>
            <CopyButton text={p.email} label={`Copy ${p.name}’s email address`} />
          </span>
        </Fact>
        <Fact label="City">{p.city}</Fact>
        <Fact label="Experience">{yearsText(p.years)}</Fact>
        <Fact label="Education">{p.profile.education}</Fact>
        <Fact label="Added">
          {fileText} {formatDaysAgoInSentence(p.importedDaysAgo, TODAY)}
        </Fact>
        <Fact label="CV files">
          <span className="flex flex-wrap items-center gap-2">
            <FileChip name={p.profile.file.name} type={p.profile.file.type} />
            {p.cvCount > 1 ? <Badge tone="info">{p.cvCount} CVs stored</Badge> : null}
          </span>
        </Fact>
      </dl>

      <section aria-labelledby={`${ids}-skills`} className="flex flex-col gap-2">
        <h3 id={`${ids}-skills`} className="text-[17px] font-bold">
          Skills
        </h3>
        {p.profile.skills.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {p.profile.skills.map((skill) => (
              <li key={skill} className="rounded-md border border-line px-2 py-0.5 text-sm text-ink-soft">
                {skill}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">No skills read yet. They are read when the CV is scored for a job.</p>
        )}
        <p className="flex items-center gap-1.5 text-sm text-pencil">
          <PencilIcon width={16} height={16} className="shrink-0" />
          Read by the AI from the CV. Check the CV if something looks wrong.
        </p>
        {p.scanned ? <p className="text-sm text-muted">The CV was a scan, read with text recognition.</p> : null}
      </section>

      <section aria-labelledby={`${ids}-jobs`} className="flex flex-col gap-3">
        <h3 id={`${ids}-jobs`} className="text-[17px] font-bold">
          Jobs
        </h3>
        {p.applications.length ? (
          <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
            {p.applications.map((a) => {
              const job = jobs.find((j) => j.id === a.jobId);
              return (
                <li key={a.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {job?.title} <span className="font-normal text-muted">({job?.code})</span>
                      {job?.status === "closed" ? <span className="ml-2 text-sm font-normal text-muted">Closed</span> : null}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Score score={a.score} label={a.label} size="sm" />
                      <StatusBadge status={a.status} />
                    </div>
                  </div>
                  <ButtonLink
                    href={`/screening?job=${a.jobId}&candidate=${a.id}`}
                    variant="secondary"
                    size="sm"
                    className="self-start sm:self-center"
                  >
                    Open in AI screening
                  </ButtonLink>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">
            Not in any job yet. Add them to a job to score this CV against its requirements.
          </p>
        )}

        {canJoin.length ? (
          <div className="flex flex-col gap-2 rounded-xl bg-mist p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <SelectField
                label="Add to a job"
                value={jobId}
                onChange={(e) => {
                  setJobId(e.target.value);
                  setJobError(undefined);
                }}
                aria-invalid={jobError ? true : undefined}
                aria-describedby={jobError ? errorId : undefined}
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
              <Button variant="secondary" onClick={add}>
                <PlusIcon width={18} height={18} />
                Add to job
              </Button>
            </div>
            {jobError ? <FieldError id={errorId}>{jobError}</FieldError> : null}
          </div>
        ) : openJobs.length === 0 ? (
          <p className="text-sm text-muted">
            There are no open jobs.{" "}
            <Link href="/jobs" className={linkClass}>
              Add a job
            </Link>{" "}
            to score this CV.
          </p>
        ) : (
          <p className="text-sm text-muted">They are already in every open job.</p>
        )}
      </section>

      <section aria-labelledby={`${ids}-delete`} className="flex flex-col items-start gap-2 border-t border-line-soft pt-5">
        <h3 id={`${ids}-delete`} className="text-[17px] font-bold">
          Delete candidate
        </h3>
        <p className="text-[15px] text-muted">
          Removes their CVs, the details read from them, and their scores and statuses for every job. The
          original emails stay in your inbox.
        </p>
        <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
          <TrashIcon width={16} height={16} />
          Delete candidate
        </Button>
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${p.name}?`}
        confirmLabel="Delete candidate"
        danger
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>This removes everything HireSorted holds about {p.name.split(" ")[0]}:</p>
        <ul className="list-disc pl-5">
          <li>
            {p.cvCount > 1 ? `${p.cvCount} CVs` : "The CV"} and the details read from {p.cvCount > 1 ? "them" : "it"}
          </li>
          <li>
            {p.applications.length
              ? `Scores and statuses for ${p.applications.length} ${p.applications.length === 1 ? "job" : "jobs"}`
              : "Their place in All CVs"}
          </li>
          <li>The list of emails sent to them</li>
        </ul>
        <p>The original emails stay in your own inbox.</p>
      </ConfirmDialog>
    </div>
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

function FileChip({ name, type }: { name: string; type: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-[13px] text-ink-soft">
      {type === "image" ? (
        <ImageFileIcon width={14} height={14} className="shrink-0" />
      ) : (
        <FileIcon width={14} height={14} className="shrink-0" />
      )}
      <span className="truncate">{name}</span>
    </span>
  );
}

/** The text of the CV, as the AI read it, in the serif used for words from a CV. */
function CvText({ person: p }: { person: Person }) {
  const { jobs } = useStore();
  const lines: string[] = [];
  for (const app of p.applications) {
    const job = jobs.find((j) => j.id === app.jobId);
    job?.requirements.forEach((req, i) => {
      const quote = evidenceFor(app, req, app.results[i] ?? "missing");
      const text = quote ? `${quote.before}${quote.mark}${quote.after}`.trim() : "";
      if (text && !lines.includes(text)) lines.push(text);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <article className="rounded-xl border border-line bg-paper p-5 font-serif shadow-[0_1px_2px_rgb(28_36_51/0.06)] sm:p-7">
        <p className="text-[24px] font-semibold leading-tight">{p.name}</p>
        <p className="mt-1 text-[15px] text-ink-soft">
          {p.currentRole}, {p.city}
        </p>
        <p className="break-all text-[15px] text-ink-soft">{p.email}</p>

        <p className="mt-6 font-sans text-sm font-bold text-muted">Experience</p>
        <p className="mt-1 text-[16px] font-semibold">
          {p.currentRole}. {yearsText(p.years)}
        </p>
        {lines.length ? (
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[16px] leading-relaxed">
            {lines.slice(0, 7).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}

        <p className="mt-6 font-sans text-sm font-bold text-muted">Education</p>
        <p className="mt-1 text-[16px]">{p.profile.education}</p>

        {p.profile.skills.length ? (
          <>
            <p className="mt-6 font-sans text-sm font-bold text-muted">Skills</p>
            <p className="mt-1 text-[16px] leading-relaxed">{p.profile.skills.join(", ")}</p>
          </>
        ) : null}
      </article>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Text read from
        <FileChip name={p.profile.file.name} type={p.profile.file.type} />
      </p>
      <p className="text-sm text-muted">
        CV files are stored privately. The original file opens through a link that expires after a few minutes.
      </p>
    </div>
  );
}
