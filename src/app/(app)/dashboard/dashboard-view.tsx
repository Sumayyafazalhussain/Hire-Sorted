"use client";

import { useState, type ReactNode } from "react";
import { InboxIcon } from "@/components/icons";
import { Score, StatusBadge } from "@/components/ui/brand";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import { formatDaysAgo, scoreLabel } from "@/lib/candidates";
import { TODAY, applications, inboxEmails, jobs, type Application } from "@/lib/fake-data";
import { mainNav } from "@/lib/nav";

const ranges = [
  { value: "7", label: "Last 7 days", days: 7, phrase: "in the last 7 days" },
  { value: "30", label: "Last 30 days", days: 30, phrase: "in the last 30 days" },
  { value: "all", label: "All time", days: Infinity, phrase: "at any time" },
] as const;

type RangeValue = (typeof ranges)[number]["value"];

const DEFAULT_JOB = "all";
const DEFAULT_RANGE: RangeValue = "30";

const openJobs = jobs.filter((job) => job.status === "open");
const openJobIds = new Set(openJobs.map((job) => job.id));
const jobTitle = (id: string) => jobs.find((job) => job.id === id)?.title ?? "";

export function DashboardView() {
  const [jobId, setJobId] = useState(DEFAULT_JOB);
  const [rangeValue, setRangeValue] = useState<RangeValue>(DEFAULT_RANGE);
  const range = ranges.find((r) => r.value === rangeValue) ?? ranges[1];

  // Everything below comes from the same filtered list, so the numbers and
  // the lists always match the filters.
  const matchesJob = (id: string | null) => (jobId === "all" ? true : id === jobId);
  const inRange = (daysAgo: number) => daysAgo < range.days;

  const apps = applications.filter(
    (a) => openJobIds.has(a.jobId) && matchesJob(a.jobId) && inRange(a.importedDaysAgo),
  );
  const notReviewed = apps.filter((a) => a.status === "new").length;
  const pending = apps.filter((a) => a.status === "pending").length;
  const waitingInInbox = inboxEmails.filter(
    (e) => !e.imported && matchesJob(e.jobId) && inRange(e.daysAgo),
  ).length;

  const shownJobs = openJobs.filter((job) => matchesJob(job.id));
  const jobRows = shownJobs.map((job) => {
    const forJob = apps.filter((a) => a.jobId === job.id);
    const best = forJob
      .filter((a) => a.status !== "rejected")
      .sort((a, b) => b.score - a.score)[0];
    return {
      job,
      notReviewed: forJob.filter((a) => a.status === "new").length,
      pending: forJob.filter((a) => a.status === "pending").length,
      best,
    };
  });

  const recent = [...apps]
    .sort((a, b) => a.importedDaysAgo - b.importedDaysAgo || b.score - a.score)
    .slice(0, 6);

  const filtersOn = jobId !== DEFAULT_JOB || rangeValue !== DEFAULT_RANGE;
  const scopeText = `${jobId === "all" ? "all open jobs" : jobTitle(jobId)}, CVs imported ${range.phrase}`;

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
            label="Imported"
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

      <section aria-label="Summary" className="flex flex-col gap-3">
        <p role="status" className="text-[15px] text-muted">
          Showing {scopeText}.
        </p>
        <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-paper">
          <Stat value={apps.length} label="CVs imported" />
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
          <ScreenLink href="/inbox" variant="secondary">
            Open inbox
          </ScreenLink>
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
        <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-paper">
          {jobRows.map(({ job, notReviewed, pending, best }) => (
            <li
              key={job.id}
              className="flex flex-col gap-4 p-4 md:grid md:grid-cols-[minmax(0,1.5fr)_5.5rem_5.5rem_minmax(0,1.4fr)_auto] md:items-center md:gap-5 md:px-5"
            >
              <div className="min-w-0">
                <p className="font-bold">{job.title}</p>
                <p className="text-sm text-muted">
                  <span className="font-bold text-ink">{job.code}</span>
                  <span className="ml-2">{job.city}</span>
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
                    <Score
                      score={best.score}
                      label={scoreLabel(best.score, best.missingMustHave)}
                      size="sm"
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted">No CVs imported {range.phrase}.</p>
                )}
              </div>
              <ScreenLink href={`/screening?job=${job.id}`} variant="secondary">
                Review
              </ScreenLink>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-heading" className="text-[21px] font-bold">
            Recently imported CVs
          </h2>
          {apps.length > 0 ? (
            <span className="text-sm text-muted">
              Showing {recent.length} of {apps.length}
            </span>
          ) : null}
        </div>
        {recent.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line-strong bg-paper p-5">
            <div>
              <p className="font-bold">No CVs imported {range.phrase}.</p>
              <p className="mt-1 text-[15px] text-muted">
                Import CVs from your inbox, or choose a longer time in the filters.
              </p>
            </div>
            <ScreenLink href="/inbox">Open inbox</ScreenLink>
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-paper">
            <div
              aria-hidden="true"
              className="hidden border-b border-line-soft px-5 py-3 text-sm text-muted md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_6rem_minmax(0,1fr)_7.5rem] md:gap-4"
            >
              <span>Candidate</span>
              <span>Job</span>
              <span>Imported</span>
              <span>AI score</span>
              <span>Status</span>
            </div>
            <ul className="divide-y divide-line-soft">
              {recent.map((a) => (
                <RecentRow key={a.id} application={a} />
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

function RecentRow({ application: a }: { application: Application }) {
  const when = formatDaysAgo(a.importedDaysAgo, TODAY);
  const whenInSentence = when === "Today" || when === "Yesterday" ? when.toLowerCase() : when;
  return (
    <li className="flex flex-col gap-2 p-4 md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_6rem_minmax(0,1fr)_7.5rem] md:items-center md:gap-4 md:px-5">
      <div className="min-w-0">
        <p className="truncate font-bold">{a.name}</p>
        <p className="truncate text-sm text-muted">{a.city}</p>
      </div>
      <p className="flex flex-wrap gap-x-1 text-sm text-muted md:contents">
        <span className="md:text-[15px] md:text-ink">
          {jobTitle(a.jobId)}
          <span className="md:hidden">,</span>
        </span>
        <span className="md:hidden">imported {whenInSentence}</span>
        <span className="hidden md:inline">{when}</span>
      </p>
      <div className="flex items-center justify-between gap-4 md:contents">
        <Score score={a.score} label={scoreLabel(a.score, a.missingMustHave)} size="sm" />
        <StatusBadge status={a.status} />
      </div>
    </li>
  );
}

/**
 * A button that opens another screen. Screens that aren't built yet show the
 * button greyed out, the same way the menu marks them "Soon".
 */
function ScreenLink({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: "primary" | "secondary";
  children: ReactNode;
}) {
  const path = href.split("?")[0];
  const ready = mainNav.some((item) => item.href === path && item.ready);
  if (!ready) {
    return (
      <button
        type="button"
        disabled
        title="This screen is built in a later step"
        className={`${buttonClass({ variant })} shrink-0`}
      >
        {children}
      </button>
    );
  }
  return (
    <ButtonLink href={href} variant={variant} className="shrink-0">
      {children}
    </ButtonLink>
  );
}
