"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CloseIcon,
  FileIcon,
  ImageFileIcon,
  LinkIcon,
  RefreshIcon,
} from "@/components/icons";
import { Badge, EmptyState, ProgressBar } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SearchField, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgo } from "@/lib/candidates";
import { TODAY, type FileType } from "@/lib/fake-data";
import { phoneBleed } from "@/lib/page-width";
import { useStore, type ImportPlan, type StoredEmail } from "@/lib/store";

const dateRanges = [
  { value: "all", label: "Any time", days: Infinity },
  { value: "1", label: "Today", days: 1 },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
] as const;

type Filters = {
  job: string;
  date: (typeof dateRanges)[number]["value"];
  query: string;
  fileType: "any" | FileType;
  attachment: "any" | "yes" | "no";
  imported: "no" | "yes" | "all";
};

const defaults: Filters = {
  job: "any",
  date: "all",
  query: "",
  fileType: "any",
  attachment: "any",
  imported: "no",
};

/** Only emails with a file can be imported. A CV sent as a link can't. */
const importable = (e: StoredEmail) => !e.imported && e.attachments.length > 0;

type Progress = { done: number; total: number; jobTitle: string };
type ResultSummary = { plan: ImportPlan; jobTitle: string; mergedNames: string[] };

/** Starts the inbox with the job and date from the page address, if any. */
export function InboxRoute() {
  const params = useSearchParams();
  const job = params.get("job") ?? undefined;
  const date = dateRanges.find((r) => r.value === params.get("date"))?.value;
  // A new address means new filters, so start the view again.
  return <InboxView key={`${job}-${date}`} initial={{ job, date }} />;
}

export function InboxView({ initial }: { initial?: Partial<Pick<Filters, "job" | "date">> }) {
  const store = useStore();
  const { jobs, emails, workspace, applications } = store;
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>(() => ({
    ...defaults,
    ...(initial?.job ? { job: initial.job } : {}),
    ...(initial?.date ? { date: initial.date } : {}),
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<ResultSummary | null>(null);
  const [checking, setChecking] = useState(false);
  const [askJobFor, setAskJobFor] = useState<string[] | null>(null);

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setAskJobFor(null);
      setFiltersOpen(false);
    },
    [],
  );

  const openJobs = jobs.filter((j) => j.status === "open");
  const chosenJob = openJobs.find((j) => j.id === filters.job);
  const range = dateRanges.find((r) => r.value === filters.date) ?? dateRanges[0];
  const q = filters.query.trim().toLowerCase();

  // Every list, count and button below uses this one filtered list.
  const filtered = emails
    .filter((e) => {
      if (chosenJob && !(e.jobId === chosenJob.id || (e.jobId === null && e.match === "possible"))) return false;
      if (e.daysAgo >= range.days) return false;
      if (filters.imported === "no" && e.imported) return false;
      if (filters.imported === "yes" && !e.imported) return false;
      if (filters.attachment === "yes" && e.attachments.length === 0) return false;
      if (filters.attachment === "no" && e.attachments.length > 0) return false;
      if (filters.fileType !== "any" && !e.attachments.some((a) => a.type === filters.fileType)) return false;
      if (q) {
        const text = [e.from.name, e.from.email, e.subject, ...e.attachments.map((a) => a.name)]
          .join(" ")
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.daysAgo - b.daysAgo || b.time.localeCompare(a.time));

  const canImport = filtered.filter(importable);
  const selectedShown = canImport.filter((e) => selected.has(e.id));
  const groups = chosenJob
    ? [
        {
          key: "strong",
          title: "Strong match",
          help: "The subject or file name has the job title or code.",
          items: filtered.filter((e) => e.jobId === chosenJob.id),
        },
        {
          key: "possible",
          title: "Possible match",
          help: "Vague emails, such as “Please find my CV”. Check them before you import.",
          items: filtered.filter((e) => e.jobId === null),
        },
      ]
    : [{ key: "all", title: "", help: "", items: filtered }];

  const activeFilters =
    (filters.job !== defaults.job ? 1 : 0) +
    (filters.date !== defaults.date ? 1 : 0) +
    (filters.fileType !== defaults.fileType ? 1 : 0) +
    (filters.attachment !== defaults.attachment ? 1 : 0) +
    (filters.imported !== defaults.imported ? 1 : 0);
  const anyFilter = activeFilters > 0 || q !== "";

  function set<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = canImport.length > 0 && selectedShown.length === canImport.length;
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedShown.length > 0 && !allSelected;
    }
  }, [selectedShown.length, allSelected]);

  function startImport(ids: string[]) {
    if (ids.length === 0 || progress) return;
    if (!chosenJob) {
      setAskJobFor(ids);
      return;
    }
    runImport(ids, chosenJob.id);
  }

  function runImport(ids: string[], jobId: string) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const plan = store.planImport(ids, jobId);
    const total = ids.length;
    setResult(null);
    setProgress({ done: 0, total, jobTitle: job.title });
    // The real import runs in small batches in the background. Pretend.
    let done = 0;
    const step = () => {
      done = Math.min(total, done + 2);
      setProgress({ done, total, jobTitle: job.title });
      if (done < total) {
        setTimeout(step, 450);
        return;
      }
      setTimeout(() => {
        store.applyImport(plan);
        setProgress(null);
        setSelected(new Set());
        const mergedNames = plan.merged.map((id) => applications.find((a) => a.id === id)?.name ?? "");
        setResult({ plan, jobTitle: job.title, mergedNames });
        const added = plan.newApplications.length;
        toast({
          message: `${added} new ${added === 1 ? "candidate" : "candidates"} for ${job.title}.`,
          link: { label: "Review", href: `/screening?job=${job.id}` },
        });
      }, 300);
    };
    setTimeout(step, 350);
  }

  if (workspace.inbox.mode === "manual") {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-[30px] font-bold leading-tight">Inbox</h1>
        <EmptyState
          title="No inbox connected yet."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <ButtonLink href="/cvs?upload=1">Upload CVs</ButtonLink>
              <ButtonLink href="/settings?section=email" variant="secondary">
                Connect your inbox
              </ButtonLink>
            </div>
          }
        >
          You chose to upload CVs yourself for now. Connect your company inbox and CVs arrive here by
          themselves.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] font-bold leading-tight">Inbox</h1>
          <p className="mt-1 text-muted">
            <span className="font-bold text-ink">{workspace.inbox.email}</span>. A CV is read only
            when you import it.
          </p>
        </div>
        <Button
          variant="secondary"
          busy={checking}
          busyLabel="Checking…"
          onClick={() => {
            setChecking(true);
            setTimeout(() => {
              setChecking(false);
              toast({ message: "No new emails since the last check." });
            }, 900);
          }}
        >
          <RefreshIcon width={18} height={18} />
          Check for new emails
        </Button>
      </div>

      {/* Filters: always shown on a laptop, behind a button on a phone. */}
      <section aria-label="Filters" className="flex flex-col gap-3">
        <div className="flex gap-2 md:hidden">
          <SearchField
            label="Search"
            placeholder="Sender, subject or file name"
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
            Filters{activeFilters ? ` (${activeFilters})` : ""}
          </Button>
        </div>
        <div
          className={`${filtersOpen ? "grid" : "hidden"} grid-cols-2 gap-3 rounded-2xl border border-line bg-paper p-4 md:grid md:grid-cols-4 md:border-0 md:bg-transparent md:p-0`}
        >
          <SelectField label="Job" value={filters.job} onChange={(e) => set("job", e.target.value)} className="col-span-2">
            <option value="any">Any job</option>
            {openJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} ({j.code})
              </option>
            ))}
          </SelectField>
          <SearchField
            label="Search"
            placeholder="Sender, subject or file name"
            value={filters.query}
            onValueChange={(v) => set("query", v)}
            className="hidden md:col-span-2 md:flex"
          />
          <SelectField label="Date" value={filters.date} onChange={(e) => set("date", e.target.value as Filters["date"])}>
            {dateRanges.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Imported" value={filters.imported} onChange={(e) => set("imported", e.target.value as Filters["imported"])}>
            <option value="no">Not imported yet</option>
            <option value="yes">Imported</option>
            <option value="all">All emails</option>
          </SelectField>
          <SelectField label="File type" value={filters.fileType} onChange={(e) => set("fileType", e.target.value as Filters["fileType"])}>
            <option value="any">Any type</option>
            <option value="pdf">PDF</option>
            <option value="word">Word</option>
            <option value="image">Image or scan</option>
          </SelectField>
          <SelectField label="Attachment" value={filters.attachment} onChange={(e) => set("attachment", e.target.value as Filters["attachment"])}>
            <option value="any">With or without</option>
            <option value="yes">Has attachment</option>
            <option value="no">No attachment</option>
          </SelectField>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-[15px] text-muted">
            {filtered.length} {filtered.length === 1 ? "email" : "emails"}
            {chosenJob ? ` for ${chosenJob.title}` : ""}
            {canImport.length !== filtered.length ? `, ${canImport.length} with a CV to import` : ""}.
          </p>
          {anyFilter ? (
            <Button variant="quiet" size="sm" onClick={() => setFilters(defaults)}>
              Clear filters
            </Button>
          ) : null}
        </div>
      </section>

      {progress ? (
        <div className="toast-in rounded-2xl border border-line bg-paper p-4 md:p-5">
          <ProgressBar
            value={(progress.done / progress.total) * 100}
            label={`Importing ${progress.done} of ${progress.total} into ${progress.jobTitle}…`}
          />
          <p className="mt-2 text-sm text-muted">You can keep working. The import carries on in the background.</p>
        </div>
      ) : null}

      {result ? <ImportResult result={result} onClose={() => setResult(null)} /> : null}

      {filtered.length === 0 ? (
        <EmptyState
          title={anyFilter ? "No emails match these filters." : "No emails waiting."}
          action={
            anyFilter ? (
              <Button variant="secondary" onClick={() => setFilters(defaults)}>
                Clear filters
              </Button>
            ) : undefined
          }
        >
          {anyFilter
            ? "Try a longer date range, or choose “All emails” under Imported."
            : "Every CV in the inbox has been imported. New emails show up here."}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Choose emails, then import. Sticks to the top while scrolling. */}
          <div className={`sticky top-[61px] z-10 md:top-0 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line bg-desk/95 ${phoneBleed} py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:bg-paper/95 sm:px-4`}>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
              <input
                ref={selectAllRef}
                type="checkbox"
                className="size-[18px]"
                checked={allSelected}
                disabled={canImport.length === 0}
                onChange={() => {
                  setSelected(allSelected ? new Set() : new Set(canImport.map((e) => e.id)));
                }}
              />
              {selectedShown.length ? `${selectedShown.length} selected` : "Select all"}
            </label>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={canImport.length === 0 || Boolean(progress)}
                onClick={() => startImport(canImport.map((e) => e.id))}
              >
                Import all filtered ({canImport.length})
              </Button>
              <Button
                size="sm"
                disabled={selectedShown.length === 0 || Boolean(progress)}
                onClick={() => startImport(selectedShown.map((e) => e.id))}
              >
                Import selected{selectedShown.length ? ` (${selectedShown.length})` : ""}
              </Button>
            </div>
          </div>

          {groups.map((group) =>
            group.key !== "all" && group.items.length === 0 ? null : (
              <section key={group.key} aria-label={group.title || "Emails"} className="flex flex-col gap-2">
                {group.title ? (
                  <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
                    <h2 className="text-[19px] font-bold">
                      {group.title} <span className="font-normal text-muted">({group.items.length})</span>
                    </h2>
                    <p className="text-sm text-muted">{group.help}</p>
                  </div>
                ) : null}
                <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line bg-paper">
                  {group.items.map((email) => (
                    <EmailRow
                      key={email.id}
                      email={email}
                      selected={selected.has(email.id)}
                      onToggle={() => toggle(email.id)}
                      jobCode={jobs.find((j) => j.id === email.jobId)?.code}
                    />
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>
      )}

      <ChooseJobDialog
        ids={askJobFor}
        jobs={openJobs}
        suggested={(() => {
          const jobIds = new Set(
            (askJobFor ?? []).map((id) => emails.find((e) => e.id === id)?.jobId).filter(Boolean),
          );
          return jobIds.size === 1 ? ([...jobIds][0] as string) : "";
        })()}
        onClose={() => setAskJobFor(null)}
        onChoose={(jobId) => {
          const ids = askJobFor ?? [];
          setAskJobFor(null);
          runImport(ids, jobId);
        }}
      />
    </div>
  );
}

function EmailRow({
  email,
  selected,
  onToggle,
  jobCode,
}: {
  email: StoredEmail;
  selected: boolean;
  onToggle: () => void;
  jobCode?: string;
}) {
  const canImport = importable(email);
  const when = email.daysAgo === 0 ? email.time : formatDaysAgo(email.daysAgo, TODAY);
  return (
    <li
      className={`flex gap-3 px-3 py-3 transition-colors sm:px-4 ${
        selected ? "bg-pen-tint/50" : canImport ? "hover:bg-mist" : ""
      }`}
    >
      <div className="flex w-11 shrink-0 justify-center pt-0.5">
        {canImport ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggle}
            aria-label={`Select the email from ${email.from.name}: ${email.subject}`}
            className="mt-1 size-[18px]"
          />
        ) : email.imported ? (
          <CheckIcon width={18} height={18} className="mt-1 text-muted" aria-hidden="true" />
        ) : null}
      </div>
      <div
        className={`flex min-w-0 flex-1 flex-col gap-1.5 ${canImport ? "cursor-pointer" : ""}`}
        onClick={canImport ? onToggle : undefined}
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate">
            <span className="font-bold">{email.from.name}</span>
            <span className="ml-2 hidden text-sm text-muted sm:inline">{email.from.email}</span>
          </p>
          <span className="shrink-0 text-sm tabular-nums text-muted">{when}</span>
        </div>
        <p className="text-[15px] text-ink-soft">{email.subject}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {email.attachments.map((file) => (
            <span
              key={file.name}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-[13px] text-ink-soft"
            >
              {file.type === "image" ? (
                <ImageFileIcon width={14} height={14} className="shrink-0" />
              ) : (
                <FileIcon width={14} height={14} className="shrink-0" />
              )}
              <span className="truncate">{file.name}</span>
            </span>
          ))}
          {email.problem === "link" ? (
            <Badge tone="warning">
              <LinkIcon width={14} height={14} />
              CV is a link
            </Badge>
          ) : email.attachments.length === 0 ? (
            <span className="text-[13px] text-muted">No attachment</span>
          ) : null}
          {email.scanned && !email.imported ? <Badge>Scanned. Text recognition is used</Badge> : null}
          {email.duplicateOf && !email.imported ? <Badge tone="info">Already a candidate</Badge> : null}
          {email.match === "possible" && !email.imported && !jobCode ? <Badge>No job in the subject</Badge> : null}
          <Outcome email={email} />
        </div>
        {email.problem === "link" ? (
          <p className="text-sm text-muted">Open the link in your email, download the CV and upload it.</p>
        ) : null}
      </div>
    </li>
  );
}

function Outcome({ email }: { email: StoredEmail }) {
  switch (email.outcome) {
    case "imported":
      return <Badge tone="neutral">Imported</Badge>;
    case "merged":
      return <Badge tone="info">Added to the existing candidate</Badge>;
    case "unreadable":
      return <Badge tone="danger">Could not read</Badge>;
    case "not-cv":
      return <Badge>Not a CV. Skipped</Badge>;
    default:
      return null;
  }
}

function ImportResult({ result, onClose }: { result: ResultSummary; onClose: () => void }) {
  const { plan, jobTitle, mergedNames } = result;
  const added = plan.newApplications.length;
  const lines = [
    added ? `${added} new ${added === 1 ? "candidate" : "candidates"}, scored and ranked.` : null,
    mergedNames.length
      ? `${mergedNames.join(", ")} sent another CV. Kept as one candidate with both CVs stored.`
      : null,
    plan.unreadable
      ? `${plan.unreadable} ${plan.unreadable === 1 ? "file" : "files"} could not be read: password-protected or damaged. Not scored.`
      : null,
    plan.notCv ? `${plan.notCv} ${plan.notCv === 1 ? "attachment was" : "attachments were"} not a CV. Skipped.` : null,
    plan.links ? `${plan.links} CV ${plan.links === 1 ? "was a link" : "were links"}. Download them from the email, then upload them in All CVs.` : null,
  ].filter(Boolean);

  return (
    <section
      role="status"
      className="toast-in relative flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 md:p-5"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss import summary"
        className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-lg text-muted hover:bg-desk hover:text-ink"
      >
        <CloseIcon width={18} height={18} />
      </button>
      <h2 className="flex items-center gap-2 pr-10 text-[19px] font-bold">
        <CheckIcon className="text-status-hired" />
        Import finished: {jobTitle}
      </h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {added + mergedNames.length > 0 ? (
        <ButtonLink href={`/screening?job=${plan.jobId}`} className="self-start">
          Review candidates
        </ButtonLink>
      ) : null}
    </section>
  );
}

function ChooseJobDialog({
  ids,
  jobs,
  suggested,
  onClose,
  onChoose,
}: {
  ids: string[] | null;
  jobs: { id: string; title: string; code: string }[];
  suggested: string;
  onClose: () => void;
  onChoose: (jobId: string) => void;
}) {
  const open = ids !== null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Import ${ids?.length ?? 0} ${ids?.length === 1 ? "email" : "emails"}`}
      description="Each CV is read and scored against the job you choose."
    >
      {open ? <ChooseJobForm key={ids.join()} jobs={jobs} suggested={suggested} onCancel={onClose} onChoose={onChoose} /> : null}
    </Dialog>
  );
}

function ChooseJobForm({
  jobs,
  suggested,
  onCancel,
  onChoose,
}: {
  jobs: { id: string; title: string; code: string }[];
  suggested: string;
  onCancel: () => void;
  onChoose: (jobId: string) => void;
}) {
  const [jobId, setJobId] = useState(suggested);
  const [error, setError] = useState<string>();
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!jobId) {
          setError("Choose the job these CVs are for.");
          return;
        }
        onChoose(jobId);
      }}
      className="flex flex-col gap-6"
    >
      <SelectField
        strongLabel
        label="Job"
        value={jobId}
        onChange={(e) => {
          setJobId(e.target.value);
          setError(undefined);
        }}
        error={error}
      >
        <option value="" disabled>
          Choose a job
        </option>
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.title} ({j.code})
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Import</Button>
      </div>
    </form>
  );
}
