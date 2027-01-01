"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDownIcon, SendIcon } from "@/components/icons";
import { CheckNote, MatchText } from "@/components/match";
import { Badge, EmptyState, Segmented } from "@/components/ui/bits";
import { StatusBadge, StatusDot } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { byBestMatch, formatDaysAgo, inventedInJobs, statusHelp, statusLabels, type InJob } from "@/lib/candidates";
import type { ApplicationsStart } from "@/lib/cvs";
import type { CandidateStatus } from "@/lib/fake-data";
import { useClock } from "@/lib/local-day";
import { useStore } from "@/lib/store";

const tabs: CandidateStatus[] = ["new", "shortlisted", "pending", "hired", "rejected", "saved"];

const scoreOptions = [
  { value: "any", label: "Any score", test: () => true },
  { value: "80", label: "80 and up", test: (s: number) => s >= 80 },
  { value: "60", label: "60 and up", test: (s: number) => s >= 60 },
  { value: "40", label: "40 and up", test: (s: number) => s >= 40 },
  { value: "under40", label: "Below 40", test: (s: number) => s < 40 },
] as const;

const dateOptions = [
  { value: "all", label: "Any time", days: Infinity },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
] as const;

type ScoreValue = (typeof scoreOptions)[number]["value"];
type DateValue = (typeof dateOptions)[number]["value"];

/** Everyone in every job, by status. `start` holds the real people. It's null when invented data is on. */
export function CandidatesView({ start }: { start: ApplicationsStart | null }) {
  const { invented, today, jobs, applications, setStatus } = useStore();
  const clock = useClock(start?.loadedAt ?? "2026-12-30T00:00:00Z");
  const day = clock.today.getTime();
  const toast = useToast();
  const [tab, setTab] = useState<CandidateStatus>("new");
  const [jobId, setJobId] = useState("any");
  const [score, setScore] = useState<ScoreValue>("any");
  const [date, setDate] = useState<DateValue>("all");

  const real = start?.applications;
  const everyone = useMemo<InJob[]>(
    () => (invented || !real ? inventedInJobs(applications, jobs) : real.map((a) => ({ ...a, importedDaysAgo: clock.daysAgo(a.addedAt) }))),
    // The clock's functions only change with the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invented, real, applications, jobs, day],
  );
  const jobById = new Map(jobs.map((j) => [j.id, j]));

  // Job, score and date apply first, so the counts on the tabs match them.
  const scoreTest = scoreOptions.find((o) => o.value === score)?.test ?? (() => true);
  const days = dateOptions.find((o) => o.value === date)?.days ?? Infinity;
  const filtered = everyone.filter(
    (a) =>
      (jobId === "any" || a.jobId === jobId) &&
      // Nobody without a score has "80 and up", or "below 40".
      (score === "any" || (a.match !== null && scoreTest(a.match.score))) &&
      a.importedDaysAgo < days,
  );
  const counts = Object.fromEntries(tabs.map((t) => [t, filtered.filter((a) => a.status === t).length])) as Record<
    CandidateStatus,
    number
  >;
  const shown = filtered.filter((a) => a.status === tab).sort(byBestMatch);
  const filtersOn = jobId !== "any" || score !== "any" || date !== "all";
  const jobName = jobId === "any" ? "all jobs" : jobById.get(jobId)?.title;

  function move(a: InJob, status: CandidateStatus) {
    const before = a.status;
    setStatus({ [a.id]: status });
    toast({
      message: `${a.name} moved to ${statusLabels[status]}.`,
      action: { label: "Undo", onClick: () => setStatus({ [a.id]: before }) },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[30px] font-bold leading-tight">Candidates</h1>
        <p className="mt-1 text-muted">
          {invented
            ? "Work through each status. A status belongs to a candidate and a job together."
            : "Everyone in your jobs, the best match first. Changing a status is coming later."}
        </p>
      </div>

      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <SelectField label="Job" value={jobId} onChange={(e) => setJobId(e.target.value)} className="col-span-2 sm:w-64">
          <option value="any">All jobs</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} ({j.code}){j.status === "closed" ? ", closed" : ""}
            </option>
          ))}
        </SelectField>
        <SelectField label="Score" value={score} onChange={(e) => setScore(e.target.value as ScoreValue)} className="sm:w-40">
          {scoreOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <SelectField label={invented ? "Imported" : "Added"} value={date} onChange={(e) => setDate(e.target.value as DateValue)} className="sm:w-40">
          {dateOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        {filtersOn ? (
          <Button
            variant="quiet"
            className="col-span-2 justify-self-start sm:col-span-1"
            onClick={() => {
              setJobId("any");
              setScore("any");
              setDate("all");
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <Segmented
        label="Status"
        value={tab}
        onChange={setTab}
        scroll
        options={tabs.map((t) => ({ value: t, label: statusLabels[t], count: counts[t] }))}
      />

      <div className="-mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className="text-[15px] text-muted">
          {shown.length} {statusLabels[tab].toLowerCase()} {shown.length === 1 ? "candidate" : "candidates"} for{" "}
          {jobName}
          <span className="hidden sm:inline">. {statusHelp[tab]}</span>.
        </p>
        {/* New candidates haven't been decided on yet, so there is nothing to tell them. */}
        {invented && tab !== "new" && shown.length > 0 ? (
          <ButtonLink
            href={`/emails?${new URLSearchParams({
              write: "1",
              status: tab,
              ...(jobId === "any" ? {} : { job: jobId }),
              ids: shown.map((a) => a.id).join(","),
            })}`}
            variant="secondary"
            size="sm"
            className="max-sm:w-full"
          >
            <SendIcon width={16} height={16} />
            Email {shown.length === 1 ? "this candidate" : `these ${shown.length} candidates`}
          </ButtonLink>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={`No ${statusLabels[tab].toLowerCase()} candidates${filtersOn ? " with these filters" : ""}.`}
          action={
            tab === "new" && !filtersOn ? (
              <ButtonLink href="/inbox">{invented ? "Import CVs" : "Open inbox"}</ButtonLink>
            ) : filtersOn ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setJobId("any");
                  setScore("any");
                  setDate("all");
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        >
          {tab === "new"
            ? everyone.length || invented
              ? "Everyone has been reviewed. New CVs show up here after you import them."
              : "Import CVs for a job from your inbox, or upload them in All CVs. They show up here with their score."
            : tab === "hired"
              ? "When you change someone’s status to Hired, they show up here."
              : `When you mark someone as ${statusLabels[tab].toLowerCase()} in AI screening, they show up here.`}
        </EmptyState>
      ) : (
        <div className="rounded-2xl border border-line bg-paper">
          <div
            aria-hidden="true"
            className="hidden border-b border-line-soft px-5 py-3 text-sm text-muted md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1fr)_6rem_11rem] md:gap-4"
          >
            <span>Candidate</span>
            <span>Job</span>
            <span>AI score</span>
            <span>{invented ? "Imported" : "Added"}</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-line-soft">
            {shown.map((a) => {
              const job = jobById.get(a.jobId);
              return (
                <li
                  key={a.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-mist md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1fr)_6rem_11rem] md:items-center md:gap-4 md:px-5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/screening?job=${a.jobId}&candidate=${a.id}`}
                      className="font-bold decoration-2 underline-offset-[3px] hover:text-pen hover:underline"
                    >
                      <bdi>{a.name}</bdi>
                    </Link>
                    {a.currentRole ? <p className="truncate text-sm text-muted">{a.currentRole}</p> : null}
                    {a.savedEarlier ? (
                      <span className="mt-1 inline-block">
                        <Badge tone="saved">Saved earlier</Badge>
                      </span>
                    ) : null}
                  </div>
                  <p className="min-w-0 text-sm text-ink-soft md:text-[15px] md:text-ink">
                    <span className="md:block md:truncate">{job?.title}</span>
                    <span className="text-muted md:text-sm">
                      <span className="md:hidden">, </span>
                      {job?.code}
                      {job?.status === "closed" ? ", closed" : ""}
                    </span>
                  </p>
                  <div className="flex items-center justify-between gap-3 md:contents">
                    <span className="flex flex-col gap-1">
                      <MatchText scored={a} />
                      {a.match ? <CheckNote count={a.match.toCheck} short /> : null}
                    </span>
                    <span className="text-sm text-muted md:text-[15px]">
                      <span className="md:hidden">{invented ? "Imported" : "Added"} </span>
                      {formatDaysAgo(a.importedDaysAgo, today)}
                    </span>
                  </div>
                  {invented ? <StatusSelect candidate={a} onChange={(s) => move(a, s)} /> : <StatusBadge status={a.status} />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function StatusSelect({ candidate, onChange }: { candidate: InJob; onChange: (s: CandidateStatus) => void }) {
  return (
    <div className="relative">
      <StatusDot status={candidate.status} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
      <select
        aria-label={`Status for ${candidate.name}`}
        value={candidate.status}
        onChange={(e) => onChange(e.target.value as CandidateStatus)}
        className="min-h-11 w-full appearance-none rounded-[10px] border border-line-strong bg-paper pl-8 pr-9 text-[15px] transition-colors hover:border-pencil focus-visible:outline-offset-0"
      >
        {tabs.map((t) => (
          <option key={t} value={t}>
            {statusLabels[t]}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        width={18}
        height={18}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
