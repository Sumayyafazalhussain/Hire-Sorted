"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AiKeyNotice } from "@/components/ai-key-notice";
import { ImportPanel, NoScannerNote } from "@/components/import-panel";
import { useImports } from "@/components/imports";
import { ReadingPanel } from "@/components/reading-panel";
import { ChevronDownIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui/bits";
import { StatusDot } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FieldError, SearchField, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgo, statusLabels, yearsText } from "@/lib/candidates";
import type { PeopleStart, RealPerson } from "@/lib/cvs";
import { choicesOf, sameCity, sameSkill } from "@/lib/choices";
import { jobText } from "@/lib/cv/experience";
import { educationLabels, type CandidateStatus, type EducationLevel, type Job } from "@/lib/fake-data";
import { askCvs } from "@/lib/inbox-api";
import { useClock, type Clock } from "@/lib/local-day";
import { phoneBleed } from "@/lib/page-width";
import { peopleFrom, type ListedPerson, type Person } from "@/lib/people";
import { useStore, type DeletedPerson } from "@/lib/store";
import { PersonDialog } from "./person-dialog";
import { RealCells, RealPersonDialog } from "./real-person";
import { SkillList } from "./skill-list";
import { UploadDialog } from "./upload-dialog";

// In completed years, so "2 years 11 months" is still 2.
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
  skill: string;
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
  skill: "any",
  date: "all",
};

/** What the AI reads from a CV. These only find people whose CV has been read. */
const READ_FILTERS = ["experience", "city", "education", "skill"] as const;

const PAGE = 20;
const columns = "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.25fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_5.5rem]";
const statuses = Object.keys(statusLabels) as CandidateStatus[];
/** How many people one request deletes, with all their files. */
const DELETE_AT_ONCE = 50;

/** What was read from someone's CV, for the filters. */
type Details = {
  /** Null when the CV's dates don't say. */
  months: number | null;
  city: string | null;
  level: EducationLevel | null;
  skills: string[];
};

/** Someone in the list: invented, or real with their files. `details` is null until their CV is read. */
type Shown = ListedPerson & { details: Details | null } & ({ invented: Person; real?: undefined } | { invented?: undefined; real: RealPerson });

function shownInvented(p: Person): Shown {
  return { ...p, details: { months: p.years * 12, city: p.city, level: p.profile.level, skills: p.profile.skills }, invented: p };
}

function shownReal(p: RealPerson, clock: Clock): Shown {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    importedDaysAgo: clock.daysAgo(p.addedAt),
    cvCount: p.files.length,
    applications: p.applications,
    details: p.read && { months: p.read.experience.months, city: p.read.city, level: p.read.level, skills: p.read.skills },
    real: p,
  };
}

/** What the search looks through. */
function searchText({ name, email, invented, real }: Shown): string {
  const more = invented
    ? [invented.currentRole, invented.profile.file.name, ...invented.profile.skills]
    : // A phone number is also found when it's typed without spaces.
      [
        real.phone ?? "",
        (real.phone ?? "").replace(/\D/g, ""),
        ...real.files.map((f) => f.name),
        ...(real.read ? [real.read.city ?? "", ...real.read.skills, ...real.read.jobs.map(jobText)] : []),
      ];
  return [name, email ?? "", ...more].join(" ").toLowerCase();
}

/** Opens the upload window, one job or one person straight away when the address asks for it. */
export function CvsRoute({ start }: { start: PeopleStart | null }) {
  const params = useSearchParams();
  const upload = params.get("upload") === "1";
  const job = params.get("job") ?? undefined;
  const person = params.get("person") ?? undefined;
  return <CvsView key={`${upload}-${job}-${person}`} start={start} startWithUpload={upload} job={job} person={person} />;
}

export function CvsView({
  start,
  startWithUpload = false,
  job: startJob,
  person: startPerson,
}: {
  /** The real people. Null when invented data is on. */
  start: PeopleStart | null;
  startWithUpload?: boolean;
  job?: string;
  person?: string;
}) {
  const { invented, today, workspace, settings, jobs, applications, library, profiles, deletePerson, restorePerson } = useStore();
  const { canImport } = useImports();
  const router = useRouter();
  const clock = useClock(start?.loadedAt ?? "2026-12-30T00:00:00Z");
  const day = clock.today.getTime();
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>(() => ({ ...defaults, ...(jobs.some((j) => j.id === startJob) && startJob ? { job: startJob } : {}) }));
  const [sort, setSort] = useState<Sort>("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [chosenId, setOpenId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  // Chosen people, and the ones waiting for "Delete?".
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toDelete, setToDelete] = useState<Shown[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  // Opened by a link: open until closed. Leaving the page and coming back
  // through the menu starts the page again without it.
  const [linkDismissed, setLinkDismissed] = useState(false);
  const openId = chosenId ?? (linkDismissed ? null : (startPerson ?? null));
  const uploadOn = invented || canImport;
  const showUpload = uploadOn && (uploadOpen || (startWithUpload && !linkDismissed));

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setOpenId(null);
      setUploadOpen(false);
      setFiltersOpen(false);
      setToDelete(null);
      setDeleteError(undefined);
    },
    [],
  );

  const realPeople = start?.people;
  const people = useMemo<Shown[]>(
    () => (invented || !realPeople ? peopleFrom(applications, library, profiles, jobs).map(shownInvented) : realPeople.map((p) => shownReal(p, clock))),
    // The clock's functions only change with the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invented, realPeople, applications, library, profiles, jobs, day],
  );
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const anyRead = people.some((p) => p.details);
  const cities = useMemo(() => choicesOf(people.map((p) => (p.details?.city ? [p.details.city] : [])), sameCity), [people]);
  const skills = useMemo(() => choicesOf(people.map((p) => p.details?.skills ?? []), sameSkill), [people]);
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const expTest = experienceRanges.find((r) => r.value === filters.experience)?.test ?? (() => true);
  const days = dateRanges.find((r) => r.value === filters.date)?.days ?? Infinity;

  // One filtered list feeds the count, the list and "Show more".
  const shown = people
    .filter((p) => {
      if (words.length) {
        const text = searchText(p);
        if (!words.every((w) => text.includes(w))) return false;
      }
      if (filters.job === "none" && p.applications.length > 0) return false;
      const forJob =
        filters.job === "any" || filters.job === "none"
          ? p.applications
          : p.applications.filter((a) => a.jobId === filters.job);
      if (filters.job !== "any" && filters.job !== "none" && forJob.length === 0) return false;
      if (filters.status !== "any" && !forJob.some((a) => a.status === filters.status)) return false;
      if (filters.experience !== "any" && (p.details?.months == null || !expTest(Math.floor(p.details.months / 12)))) return false;
      if (filters.city !== "any" && (!p.details?.city || sameCity(p.details.city) !== filters.city)) return false;
      if (filters.education !== "any" && p.details?.level !== filters.education) return false;
      if (filters.skill !== "any" && !p.details?.skills.some((skill) => sameSkill(skill) === filters.skill)) return false;
      if (p.importedDaysAgo >= days) return false;
      return true;
    })
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      // People whose experience isn't known come last.
      if (sort === "experience") return (b.details?.months ?? -1) - (a.details?.months ?? -1) || a.name.localeCompare(b.name);
      if (a.real && b.real) return b.real.addedAt.localeCompare(a.real.addedAt) || a.name.localeCompare(b.name);
      return a.importedDaysAgo - b.importedDaysAgo || a.name.localeCompare(b.name);
    });

  const visible = shown.slice(0, limit);
  const activeKeys = (Object.keys(defaults) as (keyof Filters)[]).filter((k) => k !== "query" && filters[k] !== defaults[k]);
  const anyFilter = activeKeys.length > 0 || words.length > 0;
  // They may fit, but nobody knows yet.
  const notRead = READ_FILTERS.some((key) => filters[key] !== "any") ? people.filter((p) => !p.details).length : 0;
  const openPerson = people.find((p) => p.id === openId);

  // Select all chooses everyone the filters show, not only the first page.
  const selectedShown = shown.filter((p) => selected.has(p.id));
  const allSelected = shown.length > 0 && selectedShown.length === shown.length;
  // Two clicks in the same instant both come before `deleting` is set.
  const deleteSent = useRef(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selectedShown.length > 0 && !allSelected;
  }, [selectedShown.length, allSelected]);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function unselect(list: Shown[]) {
    setSelected((s) => {
      const next = new Set(s);
      for (const p of list) next.delete(p.id);
      return next;
    });
  }

  function askToDelete(list: Shown[] | null) {
    if (deleting) return;
    setDeleteError(undefined);
    setToDelete(list);
  }

  /** Real people are gone for good, with their files, so there's no Undo. */
  async function removeReal(list: Shown[]) {
    if (deleteSent.current) return;
    deleteSent.current = true;
    setDeleting(true);
    setDeleteError(undefined);
    let error: string | undefined;
    for (let i = 0; i < list.length && !error; i += DELETE_AT_ONCE) {
      const result = await askCvs<{ deleted: number }>("delete", { people: list.slice(i, i + DELETE_AT_ONCE).map((p) => p.id) });
      if (result.deleted === undefined) error = result.error ?? "That didn’t work. Try again in a minute.";
    }
    deleteSent.current = false;
    setDeleting(false);
    router.refresh();
    // The question stays open, so they can try again.
    if (error) return setDeleteError(error);
    setToDelete(null);
    closePerson();
    unselect(list);
    toast({ message: list.length === 1 ? `${list[0].name} deleted for good.` : `${list.length} candidates deleted for good.` });
  }

  function remove(list: Shown[]) {
    if (!invented) return void removeReal(list);
    const deleted: { email: string; snapshot: DeletedPerson }[] = list.map((p) => ({
      email: p.id,
      snapshot: deletePerson(p.id),
    }));
    setToDelete(null);
    unselect(list);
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

  function closePerson() {
    setOpenId(null);
    if (!startPerson || linkDismissed) return;
    setLinkDismissed(true);
    window.history.replaceState(null, "", "/cvs");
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
              ? `City: ${cities.find((c) => c.key === filters.city)?.label ?? filters.city}`
              : key === "education"
                ? educationLabels[filters.education as EducationLevel]
                : key === "skill"
                  ? `Skill: ${skills.find((s) => s.key === filters.skill)?.label ?? filters.skill}`
                  : `Added: ${dateRanges.find((r) => r.value === filters.date)?.label ?? ""}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] font-bold leading-tight">All CVs</h1>
          <p className="mt-1 text-muted">Every CV from your inbox or uploaded here, across all jobs.</p>
        </div>
        <Button onClick={() => setUploadOpen(true)} disabled={!uploadOn}>
          <UploadIcon width={18} height={18} />
          Upload CVs
        </Button>
      </div>

      {uploadOn ? null : <NoScannerNote />}
      <ImportPanel />
      {invented ? null : <ReadingPanel people={start?.people ?? []} />}
      {invented || settings.ai || people.length === 0 ? null : (
        <AiKeyNotice>
          {anyRead
            ? "No AI key is added, so new CVs aren’t read."
            : "No AI key is added, so experience, education and skills aren’t read from CVs yet."}
        </AiKeyNotice>
      )}

      {people.length === 0 ? (
        <EmptyState
          title="No CVs yet."
          action={
            <div className="flex flex-wrap gap-2">
              {uploadOn ? <Button onClick={() => setUploadOpen(true)}>Upload CVs</Button> : null}
              <ButtonLink href="/inbox" variant="secondary">
                Open inbox
              </ButtonLink>
            </div>
          }
        >
          Import CVs from your inbox, or upload them here. Every CV you add shows up in this list.
        </EmptyState>
      ) : (
        <>
          {/* Filters: always shown on a laptop, behind a button on a phone or tablet. */}
          <section aria-label="Filters" className="flex flex-col gap-3">
            <div className="flex gap-2 lg:hidden">
              <SearchField
                label="Search"
                placeholder={anyRead ? "Name, job title or skill" : "Name, email, phone or file"}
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
              className={`${filtersOpen ? "toast-in grid" : "hidden"} grid-cols-2 gap-3 rounded-2xl border border-line bg-paper p-4 lg:grid lg:grid-cols-3 lg:border-0 lg:bg-transparent lg:p-0 xl:grid-cols-5`}
            >
              <SearchField
                label="Search"
                placeholder={anyRead ? "Name, job title or skill" : "Name, email, phone or file"}
                value={filters.query}
                onValueChange={(v) => set("query", v)}
                className="hidden lg:col-span-2 lg:flex"
              />
              <SelectField label="Job" value={filters.job} onChange={(e) => set("job", e.target.value)} className="col-span-2 lg:col-span-1 xl:col-span-2">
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
              <ReadFilter label="Experience" value={filters.experience} onChange={(v) => set("experience", v as Filters["experience"])} on={anyRead}>
                {experienceRanges.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </ReadFilter>
              <ReadFilter label="City" value={filters.city} onChange={(v) => set("city", v)} on={anyRead}>
                <option value="any">Any city</option>
                {cities.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </ReadFilter>
              <ReadFilter label="Education" value={filters.education} onChange={(v) => set("education", v as Filters["education"])} on={anyRead}>
                <option value="any">Any education</option>
                {(Object.keys(educationLabels) as EducationLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {educationLabels[l]}
                  </option>
                ))}
              </ReadFilter>
              <ReadFilter label="Skill" value={filters.skill} onChange={(v) => set("skill", v)} on={anyRead}>
                <option value="any">Any skill</option>
                {skills.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label} ({s.count})
                  </option>
                ))}
              </ReadFilter>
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
                  {countText(shown, people)}
                  {notRead ? `. ${notRead} ${notRead === 1 ? "person’s CV isn’t" : "people’s CVs aren’t"} read yet, so ${notRead === 1 ? "it’s" : "they’re"} left out` : ""}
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
                    {sorts.filter((s) => anyRead || s.value !== "experience").map((s) => (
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
                    onChange={() => setSelected(allSelected ? new Set() : new Set(shown.map((p) => p.id)))}
                  />
                  {selectedShown.length ? `${selectedShown.length} selected` : `Select all ${shown.length}`}
                </label>
                <Button
                  size="sm"
                  variant="danger"
                  className="ml-auto"
                  disabled={selectedShown.length === 0}
                  onClick={() => askToDelete(selectedShown)}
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
                    <span>{anyRead ? "Experience and education" : "Email and phone"}</span>
                    <span>{anyRead ? "Skills" : "CV files"}</span>
                    <span>Jobs</span>
                    <span>Added</span>
                  </span>
                  <span className="w-10 shrink-0" />
                </div>
                <ul className="divide-y divide-line-soft">
                  {visible.map((p) => (
                    <PersonRow
                      key={p.id}
                      name={p.name}
                      selected={selected.has(p.id)}
                      onToggle={() => toggle(p.id)}
                      onDelete={() => askToDelete([p])}
                    >
                      {p.real ? (
                        <RealCells person={p.real} jobById={jobById} words={words} added={formatDaysAgo(p.importedDaysAgo, today)} onOpen={() => setOpenId(p.id)} />
                      ) : (
                        <InventedCells person={p.invented} jobById={jobById} words={words} added={formatDaysAgo(p.importedDaysAgo, today)} onOpen={() => setOpenId(p.id)} />
                      )}
                    </PersonRow>
                  ))}
                </ul>
              </div>
              {shown.length > visible.length ? (
                <Button variant="secondary" className="self-center" onClick={() => setLimit((l) => l + PAGE)}>
                  Show {Math.min(PAGE, shown.length - visible.length)} more
                </Button>
              ) : null}
              {start?.hidden ? (
                <p className="text-sm text-muted">
                  The {people.length.toLocaleString("en")} people with the newest CVs are shown. {start.hidden.toLocaleString("en")} older{" "}
                  {start.hidden === 1 ? "one isn’t" : "ones aren’t"}.
                </p>
              ) : null}
            </div>
          )}
        </>
      )}

      <PersonDialog person={openPerson?.invented} onClose={closePerson} />
      <RealPersonDialog
        person={openPerson?.real}
        clock={clock}
        onClose={closePerson}
        onOpenOther={setOpenId}
        onDelete={() => openPerson && askToDelete([openPerson])}
      />
      <ConfirmDialog
        open={toDelete !== null}
        title={
          toDelete?.length === 1 ? `Delete ${toDelete[0].name}?` : `Delete ${toDelete?.length ?? 0} candidates?`
        }
        confirmLabel={toDelete?.length === 1 ? "Delete candidate" : `Delete ${toDelete?.length ?? 0} candidates`}
        danger
        busy={deleting}
        onConfirm={() => toDelete && remove(toDelete)}
        onCancel={() => askToDelete(null)}
      >
        {toDelete && toDelete.length > 1 ? <p className="font-bold text-ink">{namesList(toDelete)}</p> : null}
        {invented ? (
          <>
            <p>
              {toDelete?.length === 1
                ? "Their CVs, the details read from them, their scores and statuses for every job, and the list of emails sent to them are deleted."
                : "Their CVs, the details read from them, their scores and statuses for every job, and the lists of emails sent to them are deleted."}
            </p>
            <p>The original emails stay in your inbox.</p>
          </>
        ) : (
          <>
            <p>
              Their CV files, everything read from them and their place in every job are deleted. Their emails leave the Inbox
              here too, and don’t come back. <strong className="text-ink">This can’t be undone.</strong>
            </p>
            <p>
              The original emails stay in{" "}
              {workspace.inbox.email ? <span className="wrap-anywhere">{workspace.inbox.email}</span> : "your own mailbox"}.
            </p>
            <div role="alert" className="empty:hidden">
              {deleteError ? <FieldError>{deleteError}</FieldError> : null}
            </div>
          </>
        )}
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

/** A filter for something the AI reads from CVs. Off while no CV is read. */
function ReadFilter({ label, value, onChange, on, children }: { label: string; value: string; onChange: (value: string) => void; on: boolean; children: ReactNode }) {
  return (
    <SelectField label={label} value={on ? value : ""} onChange={(e) => onChange(e.target.value)} disabled={!on}>
      {on ? children : <option value="">No CVs read yet</option>}
    </SelectField>
  );
}

/** "20 people, 21 CV files", or how many of them the filters show. */
function countText(shown: Shown[], all: Shown[]) {
  if (all[0]?.invented) {
    return shown.length === all.length ? `${all.length} ${all.length === 1 ? "CV" : "CVs"}` : `Showing ${shown.length} of ${all.length} CVs`;
  }
  const files = shown.reduce((sum, p) => sum + p.cvCount, 0);
  const people = `${all.length} ${all.length === 1 ? "person" : "people"}`;
  return `${shown.length === all.length ? people : `Showing ${shown.length} of ${people}`}, ${files} CV ${files === 1 ? "file" : "files"}`;
}

/** "Sana Ahmed, Yasir Iqbal and 3 more" */
function namesList(people: Shown[]) {
  const names = people.map((p) => p.name);
  if (names.length <= 3) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/** One line: the checkbox, the columns and the delete button. */
function PersonRow({
  name,
  selected,
  onToggle,
  onDelete,
  children,
}: {
  name: string;
  selected: boolean;
  onToggle: () => void;
  onDelete: () => void;
  children: ReactNode;
}) {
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
          aria-label={`Select ${name}`}
          className="size-[18px] cursor-pointer"
        />
      </label>
      <div className={`flex min-w-0 flex-1 flex-col gap-2.5 xl:grid xl:items-start xl:gap-4 ${columns}`}>
        {children}
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${name}`}
        title="Delete candidate"
        className="relative z-10 -my-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-tint hover:text-danger"
      >
        <TrashIcon width={18} height={18} />
      </button>
    </li>
  );
}

/** The columns of an invented person, with what a pretend AI read from the CV. */
function InventedCells({
  person: p,
  jobById,
  words,
  added,
  onOpen,
}: {
  person: Person;
  jobById: Map<string, Job>;
  words: string[];
  added: string;
  onOpen: () => void;
}) {
  return (
    <>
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

      <SkillList skills={p.profile.skills} words={words} />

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
    </>
  );
}
