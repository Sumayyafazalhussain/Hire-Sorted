"use client";

import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { Badge, EmptyState } from "@/components/ui/bits";
import { Score, StatusBadge } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import {
  assess,
  byBestMatch,
  statusLabels,
  type Assessed,
  type ExperienceLabel,
} from "@/lib/candidates";
import type { CandidateStatus, Job } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { CandidateDetail } from "./candidate-detail";

const scoreOptions = [
  { value: "any", label: "Any score", test: () => true },
  { value: "80", label: "80 and up", test: (s: number) => s >= 80 },
  { value: "60", label: "60 and up", test: (s: number) => s >= 60 },
  { value: "40", label: "40 and up", test: (s: number) => s >= 40 },
  { value: "under40", label: "Below 40", test: (s: number) => s < 40 },
] as const;

type Filters = {
  score: (typeof scoreOptions)[number]["value"];
  experience: "any" | ExperienceLabel;
  mustHaves: "any" | "all" | "missing";
  skill: string;
  city: string;
  status: "any" | CandidateStatus;
};

const defaults: Filters = { score: "any", experience: "any", mustHaves: "any", skill: "any", city: "any", status: "any" };

export function ScreeningView() {
  const params = useSearchParams();
  const { jobs, applications, setStatus } = useStore();
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>(defaults);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pushedRef = useRef(false);

  useLayoutEffect(() => () => setFiltersOpen(false), []);

  const openJobs = jobs.filter((j) => j.status === "open");
  const closedJobs = jobs.filter((j) => j.status === "closed");
  // With every job closed, show a closed one rather than saying there are none.
  const job: Job | undefined = jobs.find((j) => j.id === params.get("job")) ?? openJobs[0] ?? closedJobs[0];

  const all = job
    ? applications
        .filter((a) => a.jobId === job.id)
        .map((a) => assess(a, job))
        .sort(byBestMatch)
    : [];

  // One filtered list feeds the count, the list and previous/next.
  const scoreTest = scoreOptions.find((o) => o.value === filters.score)?.test ?? (() => true);
  const skillIndex = job ? job.requirements.findIndex((r) => r.id === filters.skill) : -1;
  const shown = all.filter(
    (a) =>
      scoreTest(a.score) &&
      (filters.experience === "any" || a.experience === filters.experience) &&
      (filters.mustHaves === "any" || (filters.mustHaves === "all" ? !a.missingMustHave : a.missingMustHave)) &&
      (skillIndex < 0 || a.results[skillIndex] === "met") &&
      (filters.city === "any" || a.city === filters.city) &&
      (filters.status === "any" || a.status === filters.status),
  );

  const candidateId = params.get("candidate");
  const fromUrl = all.find((a) => a.id === candidateId);
  // On a laptop the first candidate is open when none is chosen.
  const current = fromUrl ?? shown[0];
  const index = current ? shown.findIndex((a) => a.id === current.id) : -1;
  const cities = [...new Set(all.map((a) => a.city))].sort();
  const activeFilters = (Object.keys(defaults) as (keyof Filters)[]).filter((k) => filters[k] !== defaults[k]).length;

  function url(jobId: string, candidate?: string) {
    const next = new URLSearchParams({ job: jobId });
    if (candidate) next.set("candidate", candidate);
    return `/screening?${next}`;
  }

  function chooseJob(jobId: string) {
    setFilters(defaults);
    pushedRef.current = false;
    window.history.replaceState(null, "", url(jobId));
  }

  function openCandidate(id: string) {
    if (!job) return;
    // On a phone the candidate opens as its own screen, so Back returns to
    // the list. On a laptop it opens beside the list.
    const phone = !window.matchMedia("(min-width: 768px)").matches;
    if (phone && !fromUrl) {
      pushedRef.current = true;
      window.history.pushState(null, "", url(job.id, id));
      window.scrollTo({ top: 0 });
    } else {
      window.history.replaceState(null, "", url(job.id, id));
    }
  }

  function backToList() {
    if (!job) return;
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", url(job.id));
    }
  }

  function decide(candidate: Assessed, status: CandidateStatus) {
    if (candidate.status === status) return;
    const before = candidate.status;
    setStatus({ [candidate.id]: status });
    const verbs: Record<CandidateStatus, string> = {
      new: "moved back to New",
      shortlisted: "shortlisted",
      pending: "kept pending",
      hired: "marked as hired",
      rejected: "rejected",
      saved: "saved for a future role",
    };
    toast({
      message: `${candidate.name} ${verbs[status]}.`,
      action: { label: "Undo", onClick: () => setStatus({ [candidate.id]: before }) },
    });
  }

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  if (!job) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-[30px] font-bold leading-tight">AI screening</h1>
        <EmptyState title="No jobs yet." action={<ButtonLink href="/jobs">Add a job</ButtonLink>}>
          Add a job first. Candidates are ranked against its requirements.
        </EmptyState>
      </div>
    );
  }

  const phoneDetail = Boolean(fromUrl);

  return (
    <div className="flex flex-col gap-5">
      {/* On a phone with a candidate open, the list and filters step aside. */}
      <div className={`flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between ${phoneDetail ? "hidden md:flex" : ""}`}>
        <div>
          <h1 className="text-[30px] font-bold leading-tight">AI screening</h1>
          <p className="mt-1 text-muted">Best match first. The AI suggests; you decide.</p>
        </div>
        <SelectField label="Job" value={job.id} onChange={(e) => chooseJob(e.target.value)} className="lg:w-80">
          {openJobs.length ? (
            <optgroup label="Open jobs">
              {openJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.code})
                </option>
              ))}
            </optgroup>
          ) : null}
          {closedJobs.length ? (
            <optgroup label="Closed jobs">
              {closedJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.code})
                </option>
              ))}
            </optgroup>
          ) : null}
        </SelectField>
      </div>

      {all.length === 0 && job.counts?.total ? (
        // Real people, already in this job. Scoring them comes with the next step.
        <EmptyState
          title={`${job.counts.total} ${job.counts.total === 1 ? "candidate is" : "candidates are"} waiting to be scored.`}
          action={<ButtonLink href={`/cvs?job=${job.id}`}>See their CVs</ButtonLink>}
        >
          Reading and scoring CVs with AI is coming later. Until then, everyone in {job.title} is in All CVs.
        </EmptyState>
      ) : all.length === 0 ? (
        <EmptyState
          title={`No CVs imported for ${job.title} yet.`}
          action={<ButtonLink href="/inbox">Open inbox</ButtonLink>}
        >
          Import the CVs for this job from your inbox. They are ranked here as soon as they are read.
        </EmptyState>
      ) : (
        <div className="grid gap-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
          {/* The list */}
          <section aria-label="Ranked candidates" className={`flex min-w-0 flex-col gap-3 ${phoneDetail ? "hidden md:flex" : ""}`}>
            <div className="flex items-end justify-between gap-2">
              <p role="status" className="text-[15px] text-muted">
                {shown.length === all.length
                  ? `${all.length} ${all.length === 1 ? "candidate" : "candidates"}`
                  : `Showing ${shown.length} of ${all.length} candidates`}
              </p>
              <Button
                variant="secondary"
                size="sm"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((o) => !o)}
              >
                Filters{activeFilters ? ` (${activeFilters})` : ""}
              </Button>
            </div>

            {filtersOpen ? (
              <div className="toast-in grid grid-cols-2 gap-3 rounded-2xl border border-line bg-paper p-4">
                <SelectField label="Score" value={filters.score} onChange={(e) => setFilter("score", e.target.value as Filters["score"])}>
                  {scoreOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </SelectField>
                <SelectField label="Experience" value={filters.experience} onChange={(e) => setFilter("experience", e.target.value as Filters["experience"])}>
                  <option value="any">Any</option>
                  <option value="Below">Below</option>
                  <option value="Exact">Exact</option>
                  <option value="Above">Above</option>
                </SelectField>
                <SelectField label="Must-haves" value={filters.mustHaves} onChange={(e) => setFilter("mustHaves", e.target.value as Filters["mustHaves"])}>
                  <option value="any">Any</option>
                  <option value="all">All met or partly met</option>
                  <option value="missing">Missing one or more</option>
                </SelectField>
                <SelectField label="Skill met" value={filters.skill} onChange={(e) => setFilter("skill", e.target.value)}>
                  <option value="any">Any skill</option>
                  {job.requirements.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </SelectField>
                <SelectField label="City" value={filters.city} onChange={(e) => setFilter("city", e.target.value)}>
                  <option value="any">Any city</option>
                  {cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </SelectField>
                <SelectField label="Status" value={filters.status} onChange={(e) => setFilter("status", e.target.value as Filters["status"])}>
                  <option value="any">Any status</option>
                  {(Object.keys(statusLabels) as CandidateStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {statusLabels[s]}
                    </option>
                  ))}
                </SelectField>
                {activeFilters ? (
                  <Button variant="quiet" size="sm" className="col-span-2 justify-self-start" onClick={() => setFilters(defaults)}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            ) : activeFilters ? (
              <ActiveFilters filters={filters} job={job} onClear={(key) => setFilter(key, defaults[key])} />
            ) : null}

            {shown.length === 0 ? (
              <EmptyState
                title="No candidates match these filters."
                action={
                  <Button variant="secondary" onClick={() => setFilters(defaults)}>
                    Clear filters
                  </Button>
                }
              >
                {all.length} {all.length === 1 ? "candidate is" : "candidates are"} hidden by the filters.
              </EmptyState>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {shown.map((a, i) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => openCandidate(a.id)}
                      data-name={a.name}
                      data-score={a.score}
                      aria-current={current?.id === a.id ? "true" : undefined}
                      className={`group flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                        current?.id === a.id
                          ? "md:border-pen md:bg-pen-tint/50 border-line bg-paper"
                          : "border-line bg-paper hover:border-line-strong hover:bg-mist"
                      }`}
                    >
                      <span className="w-5 shrink-0 pt-0.5 text-right text-sm tabular-nums text-muted">{i + 1}</span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-bold group-hover:text-pen">{a.name}</span>
                          <Score score={a.score} label={a.label} size="sm" />
                        </span>
                        <span className="truncate text-sm text-muted">{a.currentRole}</span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <StatusBadge status={a.status} />
                          <span className="text-sm text-muted">{a.city}</span>
                          {a.savedEarlier ? <Badge tone="saved">Saved earlier</Badge> : null}
                        </span>
                      </span>
                      <ChevronRightIcon width={16} height={16} className="mt-1 shrink-0 text-muted md:hidden" />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* The chosen candidate */}
          {current ? (
            <section
              aria-label={`${current.name}, candidate details`}
              className={`min-w-0 ${phoneDetail ? "" : "hidden md:block"}`}
            >
              <div className="mb-3 flex items-center justify-between gap-2 md:hidden">
                <Button variant="quiet" size="sm" className="-ml-2 sm:-ml-3" onClick={backToList}>
                  <ArrowLeftIcon width={18} height={18} />
                  Back to list
                </Button>
                <span className="text-sm text-muted">{job.title}</span>
              </div>
              <div className="md:sticky md:top-6 md:max-h-[calc(100dvh-3rem)] md:overflow-y-auto md:rounded-2xl md:border md:border-line md:bg-paper">
                <CandidateDetail
                  candidate={current}
                  job={job}
                  onDecide={(status) => decide(current, status)}
                  inFilteredList={index >= 0}
                  nav={
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index <= 0}
                        onClick={() => openCandidate(shown[index - 1].id)}
                        aria-label="Previous candidate"
                      >
                        <ChevronLeftIcon width={18} height={18} />
                      </Button>
                      <span className="min-w-16 text-center text-sm tabular-nums text-muted">
                        {index >= 0 ? `${index + 1} of ${shown.length}` : "Not in list"}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index < 0 || index >= shown.length - 1}
                        onClick={() => openCandidate(shown[index + 1].id)}
                        aria-label="Next candidate"
                      >
                        <ChevronRightIcon width={18} height={18} />
                      </Button>
                    </div>
                  }
                />
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ActiveFilters({
  filters,
  job,
  onClear,
}: {
  filters: Filters;
  job: Job;
  onClear: (key: keyof Filters) => void;
}) {
  const chips: { key: keyof Filters; text: string }[] = [];
  if (filters.score !== "any") chips.push({ key: "score", text: `Score: ${scoreOptions.find((o) => o.value === filters.score)?.label}` });
  if (filters.experience !== "any") chips.push({ key: "experience", text: `Experience: ${filters.experience}` });
  if (filters.mustHaves !== "any") chips.push({ key: "mustHaves", text: filters.mustHaves === "all" ? "No must-have missing" : "Missing a must-have" });
  if (filters.skill !== "any") chips.push({ key: "skill", text: `Skill: ${job.requirements.find((r) => r.id === filters.skill)?.label}` });
  if (filters.city !== "any") chips.push({ key: "city", text: `City: ${filters.city}` });
  if (filters.status !== "any") chips.push({ key: "status", text: `Status: ${statusLabels[filters.status]}` });
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Filters in use">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button
            type="button"
            onClick={() => onClear(chip.key)}
            aria-label={`Remove filter ${chip.text}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-paper px-3 text-sm transition-colors hover:border-pencil hover:bg-mist"
          >
            {chip.text}
            <span aria-hidden="true" className="text-muted">
              ×
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
