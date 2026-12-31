"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRightIcon, InboxIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui/bits";
import { Score, StatusBadge } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import {
  assessAll,
  byBestMatch,
  formatDaysAgo,
  formatDaysAgoInSentence,
  type Assessed,
} from "@/lib/candidates";
import { ImportPanel } from "@/components/import-panel";
import type { ApplicationsStart } from "@/lib/cvs";
import type { CandidateStatus } from "@/lib/fake-data";
import { useClock } from "@/lib/local-day";
import { canBeImported, useStore } from "@/lib/store";

const ranges = [
  { value: "7", label: "Last 7 days", days: 7, phrase: "in the last 7 days" },
  { value: "30", label: "Last 30 days", days: 30, phrase: "in the last 30 days" },
  { value: "all", label: "All time", days: Infinity, phrase: "at any time" },
] as const;

type RangeValue = (typeof ranges)[number]["value"];

const DEFAULT_JOB = "all";
const DEFAULT_RANGE: RangeValue = "30";

/** One person in one job. Real ones don't have a score yet. */
type Row = {
  id: string;
  name: string;
  /** Under the name: their city, or a real person's email address. */
  detail: string;
  href: string;
  jobId: string;
  status: CandidateStatus;
  importedDaysAgo: number;
  match: Assessed | null;
};

/** `start` holds the real candidates. It's null when invented data is on. */
export function DashboardView({ start }: { start: ApplicationsStart | null }) {
  const { invented, today, jobs, applications, emails } = useStore();
  const clock = useClock(start?.loadedAt ?? "2026-12-30T00:00:00Z");
  const day = clock.today.getTime();
  const [chosenJob, setJobId] = useState(DEFAULT_JOB);
  const [rangeValue, setRangeValue] = useState<RangeValue>(DEFAULT_RANGE);
  const range = ranges.find((r) => r.value === rangeValue) ?? ranges[1];

  const openJobs = jobs.filter((job) => job.status === "open");
  const openJobIds = new Set(openJobs.map((job) => job.id));
  // The chosen job may have been closed or deleted since.
  const jobId = openJobIds.has(chosenJob) ? chosenJob : DEFAULT_JOB;
  const jobTitle = (id: string) => jobs.find((job) => job.id === id)?.title ?? "";
  const real = start?.applications;
  const rows = useMemo<Row[]>(
    () =>
      invented || !real
        ? assessAll(applications, jobs).map((a) => ({
            id: a.id,
            name: a.name,
            detail: a.city,
            href: `/screening?job=${a.jobId}&candidate=${a.id}`,
            jobId: a.jobId,
            status: a.status,
            importedDaysAgo: a.importedDaysAgo,
            match: a,
          }))
        : real.map((a) => ({
            id: a.id,
            name: a.name,
            detail: a.email ?? "No email address found",
            href: `/cvs?person=${a.personId}`,
            jobId: a.jobId,
            status: a.status,
            importedDaysAgo: clock.daysAgo(a.addedAt),
            match: null,
          })),
    // The clock's functions only change with the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invented, real, applications, jobs, day],
  );

  // Everything below comes from the same filtered list, so the numbers and
  // the lists always match the filters.
  const matchesJob = (id: string | null) => (jobId === "all" ? true : id === jobId);
  const inRange = (daysAgo: number) => daysAgo < range.days;

  const apps = rows.filter(
    (a) => openJobIds.has(a.jobId) && matchesJob(a.jobId) && inRange(a.importedDaysAgo),
  );
  const notReviewed = apps.filter((a) => a.status === "new").length;
  const pending = apps.filter((a) => a.status === "pending").length;
  // Counted the same way as "with a CV to import" on the Inbox screen.
  const waitingInInbox = emails.filter(
    (e) =>
      canBeImported(e) &&
      (jobId === "all" || e.jobId === jobId || (e.jobId === null && e.match === "possible")) &&
      inRange(e.daysAgo),
  ).length;
  const inboxHref = `/inbox?date=${rangeValue}${jobId === "all" ? "" : `&job=${jobId}`}`;

  const shownJobs = openJobs.filter((job) => matchesJob(job.id));
  const jobRows = shownJobs.map((job) => {
    const forJob = apps.filter((a) => a.jobId === job.id);
    const best = forJob.flatMap((a) => (a.match && a.status !== "rejected" ? [a.match] : [])).sort(byBestMatch)[0];
    return {
      job,
      notReviewed: forJob.filter((a) => a.status === "new").length,
      pending: forJob.filter((a) => a.status === "pending").length,
      waiting: forJob.filter((a) => !a.match).length,
      best,
    };
  });

  const recent = [...apps]
    // Real ones already come newest first.
    .sort((a, b) => a.importedDaysAgo - b.importedDaysAgo || (b.match?.score ?? 0) - (a.match?.score ?? 0))
    .slice(0, 6);

  const filtersOn = jobId !== DEFAULT_JOB || rangeValue !== DEFAULT_RANGE;
  const scopeText = `${jobId === "all" ? "all open jobs" : jobTitle(jobId)}, ${invented ? "CVs imported" : "candidates added"} ${range.phrase}`;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="text-[30px] font-bold leading-tight">Dashboard</h1>
        <div className="grid grid-cols-2 items-end gap-3 sm:flex">
          <SelectField
            label="Job"
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="sm:w-60"
          >
            <option value="all">All open jobs</option>
            {openJobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title} ({job.code})
              </option>
            ))}
          </SelectField>
          <SelectField
            label={invented ? "Imported" : "Added"}
            value={rangeValue}
            onChange={(e) => setRangeValue(e.target.value as RangeValue)}
            className="sm:w-44"
          >
            {ranges.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </SelectField>
          {filtersOn ? (
            <Button
              variant="quiet"
              className="col-span-2 justify-self-start sm:col-span-1"
              onClick={() => {
                setJobId(DEFAULT_JOB);
                setRangeValue(DEFAULT_RANGE);
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      </div>

      <ImportPanel />

      <section aria-label="Summary" className="flex flex-col gap-3">
        <p role="status" className="text-[15px] text-muted">
          Showing {scopeText}.
        </p>
        <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-paper">
          <Stat value={apps.length} label={invented ? "CVs imported" : apps.length === 1 ? "Candidate" : "Candidates"} />
          <Stat value={notReviewed} label="Not reviewed yet" />
          <Stat value={pending} label="Reviewed, not decided" />
        </dl>
      </section>

      {waitingInInbox > 0 ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between md:px-5">
          <p className="flex items-start gap-3 text-[15px] leading-relaxed">
            <InboxIcon className="mt-0.5 shrink-0 text-muted" />
            <span>
              <strong>
                {waitingInInbox} {waitingInInbox === 1 ? "email" : "emails"} with a CV
              </strong>{" "}
              {waitingInInbox === 1 ? "hasn’t" : "haven’t"} been imported yet.
            </span>
          </p>
          <ButtonLink href={inboxHref} variant="secondary" className="shrink-0">
            Open inbox
          </ButtonLink>
        </section>
      ) : null}

      <section aria-labelledby="open-jobs-heading" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="open-jobs-heading" className="text-[21px] font-bold">
            Open jobs
          </h2>
          <span className="text-sm text-muted">
            {shownJobs.length} of {openJobs.length}
          </span>
        </div>
        {openJobs.length === 0 ? (
          <EmptyState
            title={jobs.length ? "No open jobs." : "No jobs yet."}
            action={<ButtonLink href="/jobs">{jobs.length ? "See jobs" : "Add a job"}</ButtonLink>}
          >
            {jobs.length
              ? "Reopen a job or add a new one. Open jobs show here with their best match."
              : "Add a job first. Candidates are ranked against its requirements."}
          </EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-paper">
            {jobRows.map(({ job, notReviewed, pending, waiting, best }) => (
              <li
                key={job.id}
                className="flex flex-col gap-4 p-4 md:grid md:grid-cols-[minmax(0,1.5fr)_5.5rem_5.5rem_minmax(0,1.4fr)_auto] md:items-center md:gap-5 md:px-5"
              >
                <div className="min-w-0">
                  <Link
                    href={`/screening?job=${job.id}`}
                    className="font-bold hover:text-pen hover:underline decoration-2 underline-offset-[3px]"
                  >
                    {job.title}
                  </Link>
                  <p className="text-sm text-muted">
                    <span className="font-bold text-ink">{job.code}</span>{" "}
                    <span className="ml-1">{job.city}</span>
                  </p>
                </div>
                <div className="flex gap-8 md:contents">
                  <Count value={notReviewed} label="Not reviewed" />
                  <Count value={pending} label="Pending" />
                </div>
                <div className="min-w-0">
                  {best ? (
                    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                      <p className="flex min-w-0 flex-col">
                        <span className="text-sm text-muted">Best match</span>
                        <span className="truncate font-bold">{best.name}</span>
                      </p>
                      <Score score={best.score} label={best.label} size="sm" />
                    </div>
                  ) : waiting ? (
                    <p className="text-sm text-muted">Not scored yet</p>
                  ) : (
                    <p className="text-sm text-muted">No CVs imported {range.phrase}.</p>
                  )}
                </div>
                <ButtonLink
                  href={waiting ? `/cvs?job=${job.id}` : `/screening?job=${job.id}`}
                  variant="secondary"
                  className="shrink-0"
                  aria-label={waiting ? `See the CVs for ${job.title}` : `Review ${job.title}`}
                >
                  {waiting ? "See CVs" : "Review"}
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-heading" className="text-[21px] font-bold">
            {invented ? "Recently imported CVs" : "Newest candidates"}
          </h2>
          {apps.length > 0 ? (
            <span className="flex flex-wrap items-baseline justify-end gap-x-3 text-sm text-muted">
              <span className="hidden sm:inline">
                Showing {recent.length} of {apps.length}
              </span>
              <Link
                href="/cvs"
                className="font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen"
              >
                See all CVs
              </Link>
            </span>
          ) : null}
        </div>
        {recent.length === 0 ? (
          <EmptyState
            title={`No CVs imported ${range.phrase}.`}
            action={<ButtonLink href="/inbox">Open inbox</ButtonLink>}
          >
            Import CVs from your inbox, or choose a longer time in the filters.
          </EmptyState>
        ) : (
          <div className="rounded-2xl border border-line bg-paper">
            <div
              aria-hidden="true"
              className="hidden border-b border-line-soft px-5 py-3 text-sm text-muted md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_6rem_minmax(0,1fr)_7.5rem] md:gap-4"
            >
              <span>Candidate</span>
              <span>Job</span>
              <span>{invented ? "Imported" : "Added"}</span>
              <span>AI score</span>
              <span>Status</span>
            </div>
            <ul className="divide-y divide-line-soft">
              {recent.map((a) => (
                <RecentRow key={a.id} row={a} jobTitle={jobTitle(a.jobId)} today={today} />
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse justify-end gap-1.5 p-4 md:p-5">
      <dt className="text-sm leading-snug text-muted md:text-[15px]">{label}</dt>
      <dd className="text-[28px] font-bold leading-none tabular-nums md:text-[34px]">{value}</dd>
    </div>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <p className="flex flex-col">
      <span className="text-[22px] font-bold leading-tight tabular-nums">{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </p>
  );
}

function RecentRow({ row: a, jobTitle, today }: { row: Row; jobTitle: string; today: Date }) {
  const when = formatDaysAgo(a.importedDaysAgo, today);
  return (
    <li className="relative flex flex-col gap-2 p-4 transition-colors hover:bg-mist md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_6rem_minmax(0,1fr)_7.5rem] md:items-center md:gap-4 md:px-5">
      <div className="min-w-0">
        <Link
          href={a.href}
          className="block truncate font-bold after:absolute after:inset-0 after:content-[''] hover:text-pen"
        >
          {a.name}
        </Link>
        <p className="truncate text-sm text-muted">{a.detail}</p>
      </div>
      <p className="flex flex-wrap gap-x-1 text-sm text-muted md:contents">
        <span className="md:text-[15px] md:text-ink">
          {jobTitle}
          <span className="md:hidden">,</span>
        </span>
        <span className="md:hidden">{a.match ? "imported" : "added"} {formatDaysAgoInSentence(a.importedDaysAgo, today)}</span>
        <span className="hidden md:inline">{when}</span>
      </p>
      <div className="flex items-center justify-between gap-4 md:contents">
        {a.match ? <Score score={a.match.score} label={a.match.label} size="sm" /> : <span className="text-sm text-muted">Not scored yet</span>}
        <span className="flex items-center justify-between gap-2">
          <StatusBadge status={a.status} />
          <ChevronRightIcon width={16} height={16} className="hidden text-muted md:block" />
        </span>
      </div>
    </li>
  );
}
