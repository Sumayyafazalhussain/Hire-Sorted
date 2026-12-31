"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDownIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { Badge, EmptyState } from "@/components/ui/bits";
import { StatusDot } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SearchField, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgo, statusLabels, yearsText } from "@/lib/candidates";
import { TODAY, educationLabels, type CandidateStatus, type EducationLevel, type Job } from "@/lib/fake-data";
import { phoneBleed } from "@/lib/page-width";
import { peopleFrom, type Person } from "@/lib/people";
import { useStore, type DeletedPerson } from "@/lib/store";
import { PersonDialog } from "./person-dialog";
import { UploadDialog } from "./upload-dialog";

const experienceRanges = [
  { value: "any", label: "Any experience", test: () => true },
  { value: "0", label: "Less than 1 year", test: (y: number) => y < 1 },
  { value: "1", label: "1 to 2 years", test: (y: number) => y >= 1 && y <= 2 },
  { value: "3", label: "3 to 5 years", test: (y: number) => y >= 3 && y <= 5 },
  { value: "6", label: "More than 5 years", test: (y: number) => y > 5 },
] as const;

const dateRanges = [
  { value: "all", label: "Any time", days: Infinity },
  { value: "1", label: "Today", days: 1 },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
] as const;

const sorts = [
  { value: "newest", label: "Newest first" },
  { value: "name", label: "Name, A to Z" },
  { value: "experience", label: "Most experience" },
] as const;

type Filters = {
  query: string;
  /** "none" means CVs that are not in any job yet. */
  job: string;
  status: "any" | CandidateStatus;
  experience: (typeof experienceRanges)[number]["value"];
  city: string;
  education: "any" | EducationLevel;
  date: (typeof dateRanges)[number]["value"];
};

type Sort = (typeof sorts)[number]["value"];

const defaults: Filters = {
  query: "",
  job: "any",
  status: "any",
  experience: "any",
  city: "any",
  education: "any",
  date: "all",
};

const PAGE = 20;
const columns = "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.25fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_5.5rem]";
const statuses = Object.keys(statusLabels) as CandidateStatus[];

/** Opens the upload window straight away when the address asks for it. */
export function CvsRoute() {
  const params = useSearchParams();
  const upload = params.get("upload") === "1";
  return <CvsView key={upload ? "upload" : "list"} startWithUpload={upload} />;
}

export function CvsView({ startWithUpload = false }: { startWithUpload?: boolean }) {
  const { invented, jobs, applications, library, profiles, deletePerson, restorePerson } = useStore();
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>(defaults);
  const [sort, setSort] = useState<Sort>("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [openEmail, setOpenEmail] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  // Chosen people, by email address, and the ones waiting for "Delete?".
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toDelete, setToDelete] = useState<Person[] | null>(null);
  // Opened by a link: open until closed. Leaving the page and coming back
  // through the menu starts the page again without it.
  const [linkDismissed, setLinkDismissed] = useState(false);
  // Uploading isn't connected to the database yet, so it only works with invented data.
  const showUpload = invented && (uploadOpen || (startWithUpload && !linkDismissed));

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setOpenEmail(null);
      setUploadOpen(false);
      setFiltersOpen(false);
      setToDelete(null);
    },
    [],
  );

  const people = useMemo(() => peopleFrom(applications, library, profiles, jobs), [applications, library, profiles, jobs]);
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const cities = [...new Set(people.map((p) => p.city))].sort();
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const expTest = experienceRanges.find((r) => r.value === filters.experience)?.test ?? (() => true);
  const days = dateRanges.find((r) => r.value === filters.date)?.days ?? Infinity;

  // One filtered list feeds the count, the list and "Show more".
  const shown = people
    .filter((p) => {
      if (words.length) {
        const text = [p.name, p.currentRole, p.email, p.profile.file.name, ...p.profile.skills].join(" ").toLowerCase();
        if (!words.every((w) => text.includes(w))) return false;
      }
      if (filters.job === "none" && p.applications.length > 0) return false;
      const forJob =
        filters.job === "any" || filters.job === "none"
          ? p.applications
          : p.applications.filter((a) => a.jobId === filters.job);
      if (filters.job !== "any" && filters.job !== "none" && forJob.length === 0) return false;
      if (filters.status !== "any" && !forJob.some((a) => a.status === filters.status)) return false;
      if (!expTest(p.years)) return false;
      if (filters.city !== "any" && p.city !== filters.city) return false;
      if (filters.education !== "any" && p.profile.level !== filters.education) return false;
      if (p.importedDaysAgo >= days) return false;
      return true;
    })
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "experience") return b.years - a.years || a.name.localeCompare(b.name);
      return a.importedDaysAgo - b.importedDaysAgo || a.name.localeCompare(b.name);
    });

  const visible = shown.slice(0, limit);
  const activeKeys = (Object.keys(defaults) as (keyof Filters)[]).filter((k) => k !== "query" && filters[k] !== defaults[k]);
  const anyFilter = activeKeys.length > 0 || words.length > 0;
  const openPerson = people.find((p) => p.email === openEmail);

  // Select all chooses everyone the filters show, not only the first page.
  const selectedShown = shown.filter((p) => selected.has(p.email));
  const allSelected = shown.length > 0 && selectedShown.length === shown.length;
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selectedShown.length > 0 && !allSelected;
  }, [selectedShown.length, allSelected]);

  function toggle(email: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  }

  function remove(list: Person[]) {
    const deleted: { email: string; snapshot: DeletedPerson }[] = list.map((p) => ({
      email: p.email,
      snapshot: deletePerson(p.email),
    }));
    setToDelete(null);
    setSelected((s) => {
      const next = new Set(s);
      for (const p of list) next.delete(p.email);
      return next;
    });
    toast({
      message: list.length === 1 ? `${list[0].name} deleted.` : `${list.length} candidates deleted.`,
      action: {
        label: "Undo",
        onClick: () => deleted.forEach((d) => restorePerson(d.email, d.snapshot)),
      },
    });
  }

  function set<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setLimit(PAGE);
  }

  function clearAll() {
    setFilters(defaults);
    setLimit(PAGE);
  }

  function closeUpload() {
    setUploadOpen(false);
    if (!startWithUpload || linkDismissed) return;
    setLinkDismissed(true);
    // Tidy the address, so reloading doesn't open the window again.
    window.history.replaceState(null, "", "/cvs");
  }

  const chips: { key: keyof Filters; text: string }[] = activeKeys.map((key) => ({
    key,
    text:
      key === "job"
        ? filters.job === "none"
          ? "Not in a job"
          : `Job: ${jobById.get(filters.job)?.code ?? ""}`
        : key === "status"
          ? `Status: ${statusLabels[filters.status as CandidateStatus]}`
          : key === "experience"
            ? (experienceRanges.find((r) => r.value === filters.experience)?.label ?? "")
            : key === "city"
              ? `City: ${filters.city}`
              : key === "education"
                ? educationLabels[filters.education as EducationLevel]
                : `Added: ${dateRanges.find((r) => r.value === filters.date)?.label ?? ""}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] font-bold leading-tight">All CVs</h1>
          <p className="mt-1 text-muted">Every CV from your inbox or uploaded here, across all jobs.</p>
        </div>
        {invented ? (
          <Button onClick={() => setUploadOpen(true)}>
            <UploadIcon width={18} height={18} />
            Upload CVs
          </Button>
        ) : (
          <p className="flex min-h-11 items-center gap-2 text-[15px] text-muted">
            <UploadIcon width={18} height={18} className="shrink-0" />
            Upload CVs
            <Badge>Coming later</Badge>
          </p>
        )}
      </div>

      {people.length === 0 ? (
        <EmptyState
          title="No CVs yet."
          action={
            <div className="flex flex-wrap gap-2">
              {invented ? <Button onClick={() => setUploadOpen(true)}>Upload CVs</Button> : null}
              <ButtonLink href="/inbox" variant="secondary">
                Open inbox
              </ButtonLink>
            </div>
          }
        >
          {invented
            ? "Import CVs from your inbox, or upload them here. Every CV you add shows up in this list."
            : "Every CV from your inbox will show up in this list. Uploading CVs is coming later."}
        </EmptyState>
      ) : (
        <>
          {/* Filters: always shown on a laptop, behind a button on a phone or tablet. */}
          <section aria-label="Filters" className="flex flex-col gap-3">
            <div className="flex gap-2 lg:hidden">
              <SearchField
                label="Search"
                placeholder="Name, job title or skill"
                value={filters.query}
                onValueChange={(v) => set("query", v)}
                className="flex-1"
              />
              <Button
                variant="secondary"
                className="self-end"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((o) => !o)}
              >
                Filters{activeKeys.length ? ` (${activeKeys.length})` : ""}
              </Button>
            </div>
            <div
              className={`${filtersOpen ? "grid" : "hidden"} toast-in grid-cols-2 gap-3 rounded-2xl border border-line bg-paper p-4 lg:grid lg:animate-none lg:grid-cols-4 lg:border-0 lg:bg-transparent lg:p-0`}
            >
              <SearchField
                label="Search"
                placeholder="Name, job title or skill"
                value={filters.query}
                onValueChange={(v) => set("query", v)}
                className="hidden lg:col-span-2 lg:flex"
              />
              <SelectField label="Job" value={filters.job} onChange={(e) => set("job", e.target.value)} className="col-span-2 lg:col-span-1">
                <option value="any">Any job</option>
                <option value="none">Not in a job yet</option>
                <JobOptions jobs={jobs} />
              </SelectField>
              <SelectField label="Status" value={filters.status} onChange={(e) => set("status", e.target.value as Filters["status"])}>
                <option value="any">Any status</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabels[s]}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Experience" value={filters.experience} onChange={(e) => set("experience", e.target.value as Filters["experience"])}>
                {experienceRanges.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </SelectField>
              <SelectField label="City" value={filters.city} onChange={(e) => set("city", e.target.value)}>
                <option value="any">Any city</option>
                {cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </SelectField>
              <SelectField label="Education" value={filters.education} onChange={(e) => set("education", e.target.value as Filters["education"])}>
                <option value="any">Any education</option>
                {(Object.keys(educationLabels) as EducationLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {educationLabels[l]}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Added" value={filters.date} onChange={(e) => set("date", e.target.value as Filters["date"])}>
                {dateRanges.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </SelectField>
            </div>

            {/* What is filtered, when the filters are tucked away. */}
            {!filtersOpen && chips.length ? (
              <ul className="flex flex-wrap gap-1.5 lg:hidden" aria-label="Filters in use">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button
                      type="button"
                      onClick={() => set(chip.key, defaults[chip.key])}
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
            ) : null}

            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div className="flex flex-wrap items-center gap-x-2">
                <p role="status" className="text-[15px] text-muted">
                  {shown.length === people.length
                    ? `${people.length} ${people.length === 1 ? "CV" : "CVs"}`
                    : `Showing ${shown.length} of ${people.length} CVs`}
                </p>
                {anyFilter ? (
                  <Button variant="quiet" size="sm" onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-sm text-muted">
                Sort by
                <span className="relative">
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as Sort)}
                    className="min-h-10 appearance-none rounded-[10px] border border-line-strong bg-paper pl-3 pr-9 text-[15px] text-ink transition-colors hover:border-pencil focus-visible:outline-offset-0"
                  >
                    {sorts.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon
                    width={16}
                    height={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                  />
                </span>
              </label>
            </div>
          </section>

          {shown.length === 0 ? (
            <EmptyState
              title={words.length ? `No CVs match “${filters.query.trim()}”.` : "No CVs match these filters."}
              action={
                <Button variant="secondary" onClick={clearAll}>
                  Clear filters
                </Button>
              }
            >
              Try fewer words, such as one skill, or a longer time under Added.
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Choose CVs, then delete them. Sticks to the top while scrolling. */}
              <div
                className={`sticky top-[61px] z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line bg-desk/95 ${phoneBleed} py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:bg-paper/95 sm:px-4 md:top-0`}
              >
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    className="size-[18px]"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(shown.map((p) => p.email)))}
                  />
                  {selectedShown.length ? `${selectedShown.length} selected` : `Select all ${shown.length}`}
                </label>
                <Button
                  size="sm"
                  variant="danger"
                  className="ml-auto"
                  disabled={selectedShown.length === 0}
                  onClick={() => setToDelete(selectedShown)}
                >
                  <TrashIcon width={16} height={16} />
                  Delete{selectedShown.length ? ` (${selectedShown.length})` : ""}
                </Button>
              </div>
              <div className="rounded-2xl border border-line bg-paper">
                <div
                  aria-hidden="true"
                  className="hidden items-center gap-3 border-b border-line-soft py-3 pl-3 pr-3 text-sm text-muted xl:flex"
                >
                  <span className="w-11 shrink-0" />
                  <span className={`grid flex-1 gap-4 ${columns}`}>
                    <span>Candidate</span>
                    <span>Experience and education</span>
                    <span>Skills</span>
                    <span>Jobs</span>
                    <span>Added</span>
                  </span>
                  <span className="w-10 shrink-0" />
                </div>
                <ul className="divide-y divide-line-soft">
                  {visible.map((p) => (
                    <PersonRow
                      key={p.email}
                      person={p}
                      jobById={jobById}
                      words={words}
                      selected={selected.has(p.email)}
                      onToggle={() => toggle(p.email)}
                      onOpen={() => setOpenEmail(p.email)}
                      onDelete={() => setToDelete([p])}
                    />
                  ))}
                </ul>
              </div>
              {shown.length > visible.length ? (
                <Button variant="secondary" className="self-center" onClick={() => setLimit((l) => l + PAGE)}>
                  Show {Math.min(PAGE, shown.length - visible.length)} more
                </Button>
              ) : null}
            </div>
          )}
        </>
      )}

      <PersonDialog person={openPerson} onClose={() => setOpenEmail(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        title={
          toDelete?.length === 1 ? `Delete ${toDelete[0].name}?` : `Delete ${toDelete?.length ?? 0} candidates?`
        }
        confirmLabel={toDelete?.length === 1 ? "Delete candidate" : `Delete ${toDelete?.length ?? 0} candidates`}
        danger
        onConfirm={() => toDelete && remove(toDelete)}
        onCancel={() => setToDelete(null)}
      >
        {toDelete && toDelete.length > 1 ? <p className="font-bold text-ink">{namesList(toDelete)}</p> : null}
        <p>
          {toDelete?.length === 1
            ? "Their CVs, the details read from them, their scores and statuses for every job, and the list of emails sent to them are deleted."
            : "Their CVs, the details read from them, their scores and statuses for every job, and the lists of emails sent to them are deleted."}
        </p>
        <p>The original emails stay in your inbox.</p>
      </ConfirmDialog>
      <UploadDialog open={showUpload} onClose={closeUpload} />
    </div>
  );
}

export function JobOptions({ jobs }: { jobs: Job[] }) {
  const open = jobs.filter((j) => j.status === "open");
  const closed = jobs.filter((j) => j.status === "closed");
  return (
    <>
      <optgroup label="Open jobs">
        {open.map((j) => (
          <option key={j.id} value={j.id}>
            {j.title} ({j.code})
          </option>
        ))}
      </optgroup>
      {closed.length ? (
        <optgroup label="Closed jobs">
          {closed.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} ({j.code})
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

/** "Sana Ahmed, Yasir Iqbal and 3 more" */
function namesList(people: Person[]) {
  const names = people.map((p) => p.name);
  if (names.length <= 3) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

function PersonRow({
  person: p,
  jobById,
  words,
  selected,
  onToggle,
  onOpen,
  onDelete,
}: {
  person: Person;
  jobById: Map<string, Job>;
  words: string[];
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  // Skills that match the search come first, so you can see why it matched.
  const matches = (skill: string) => words.some((w) => skill.toLowerCase().includes(w));
  const skills = [...p.profile.skills].sort((a, b) => Number(matches(b)) - Number(matches(a)));
  const extra = skills.length - 4;
  const added = formatDaysAgo(p.importedDaysAgo, TODAY);

  return (
    <li
      className={`relative isolate flex items-start gap-1 py-4 pl-1.5 pr-1.5 transition-colors sm:gap-3 sm:pl-3 sm:pr-3 ${
        selected ? "bg-pen-tint/50" : "hover:bg-mist"
      }`}
    >
      {/* The checkbox and the delete button sit above the row-wide button. */}
      <label className="relative z-10 -my-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          aria-label={`Select ${p.name}`}
          className="size-[18px] cursor-pointer"
        />
      </label>
      <div className={`flex min-w-0 flex-1 flex-col gap-2.5 xl:grid xl:items-start xl:gap-4 ${columns}`}>
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            {/* The whole row opens the CV; the name is the button for keyboards and screen readers. */}
            <button
              type="button"
              onClick={onOpen}
              className="min-w-0 truncate text-left font-bold decoration-2 underline-offset-[3px] after:absolute after:inset-0 hover:text-pen hover:underline"
            >
              {p.name}
            </button>
            <span className="shrink-0 text-sm text-muted xl:hidden">{added}</span>
          </div>
          <p className="truncate text-sm text-ink-soft">{p.currentRole}</p>
          <p className="text-sm text-muted">{p.city}</p>
        </div>

        <div className="flex min-w-0 flex-col text-sm">
          <span>
            <span className="text-muted xl:hidden">Experience: </span>
            {yearsText(p.years)}
          </span>
          <span className="line-clamp-2 text-muted">{p.profile.education}</span>
        </div>

        {skills.length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {skills.slice(0, 4).map((skill) => (
              <li
                key={skill}
                className={`rounded-md border px-2 py-0.5 text-[13px] ${
                  matches(skill) ? "border-ink font-bold text-ink" : "border-line text-ink-soft"
                }`}
              >
                {skill}
              </li>
            ))}
            {extra > 0 ? <li className="px-1 py-0.5 text-[13px] text-muted">and {extra} more</li> : null}
          </ul>
        ) : (
          <span className="text-sm text-muted">No skills read yet</span>
        )}

        {p.applications.length ? (
          <ul className="flex flex-col gap-1" aria-label="Jobs">
            {p.applications.map((a) => {
              const job = jobById.get(a.jobId);
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-x-1.5 text-sm">
                  <span className="font-bold">{job?.code}</span>
                  <StatusDot status={a.status} />
                  <span className="text-ink-soft">{statusLabels[a.status]}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <span className="text-sm text-muted">Not in a job yet</span>
        )}

        <span className="hidden text-sm text-muted xl:block">{added}</span>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${p.name}`}
        title="Delete candidate"
        className="relative z-10 -my-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-tint hover:text-danger"
      >
        <TrashIcon width={18} height={18} />
      </button>
    </li>
  );
}
