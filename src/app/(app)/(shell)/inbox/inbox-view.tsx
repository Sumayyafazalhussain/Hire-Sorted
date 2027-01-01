"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AiKeyNotice, useAiReady } from "@/components/ai-key-notice";
import { ImportPanel, NoScannerNote } from "@/components/import-panel";
import { useImports } from "@/components/imports";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  FileIcon,
  ImageFileIcon,
  LinkIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/icons";
import { Badge, EmptyState, ProgressBar } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SearchField, SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgo, formatDaysAgoInSentence } from "@/lib/candidates";
import { OUTCOME_LABEL, problemText } from "@/lib/cv/outcomes";
import type { FileType, InboxDetails } from "@/lib/fake-data";
import { askInbox } from "@/lib/inbox-api";
import { useClock } from "@/lib/local-day";
import { checkProblem } from "@/lib/mail/problems";
import type { SkippedResult } from "@/lib/mail/load-emails";
import { phoneBleed } from "@/lib/page-width";
import { canBeImported, useStore, type ImportPlan, type StoredEmail } from "@/lib/store";
import * as server from "./actions";
import { SkippedDialog, type SkippedState } from "./skipped-dialog";
import { useInboxCheck } from "./use-inbox-check";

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
  const { jobs, emails, workspace, applications, settings, invented } = store;
  /** Only for a real inbox. With invented data on, it's never checked or changed. */
  const details = invented ? undefined : workspace.inbox.details;
  const aiReady = useAiReady();
  const imports = useImports();
  const toast = useToast();
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(() => ({
    ...defaults,
    ...(initial?.job ? { job: initial.job } : {}),
    ...(initial?.date ? { date: initial.date } : {}),
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // These two are for the pretend import of invented data.
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<ResultSummary | null>(null);
  const [pretending, setPretending] = useState(false);
  // Two clicks in the same instant both come before the button is off.
  const startSent = useRef(false);
  const [starting, setStarting] = useState(false);
  const { checking, check } = useInboxCheck(details !== undefined);
  const [skipped, setSkipped] = useState<SkippedState | null>(null);
  const skippedAsk = useRef(0);
  const [deleting, setDeleting] = useState(false);
  const [askJobFor, setAskJobFor] = useState<string[] | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [deleteFrom, setDeleteFrom] = useState<"app" | "mailbox">("app");

  function closeSkipped() {
    // An answer that comes after closing is thrown away.
    skippedAsk.current++;
    setSkipped(null);
  }

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setAskJobFor(null);
      setDeleteIds(null);
      setFiltersOpen(false);
      closeSkipped();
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

  /** Real imports save people without an AI key. They're off until there's a virus scanner. */
  const importOn = details ? imports.canImport : aiReady;
  const canImport = filtered.filter(canBeImported);
  // Any email can be chosen, to delete it. Only those with a CV can be imported.
  const selectedShown = filtered.filter((e) => selected.has(e.id));
  const selectedImportable = selectedShown.filter(canBeImported);
  const groups = chosenJob
    ? [
        {
          key: "strong",
          title: "Strong match",
          help: "The email or its file name has the job title or code.",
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

  const allSelected = filtered.length > 0 && selectedShown.length === filtered.length;
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedShown.length > 0 && !allSelected;
    }
  }, [selectedShown.length, allSelected]);

  // Deleting only removes emails. Candidates imported from them stay.
  const canTrash = !details && settings.mailboxDelete && workspace.inbox.mode === "connected";

  // Always ask first. "HireSorted only" is picked first when Trash is on too.
  function requestDelete(ids: string[]) {
    if (ids.length === 0 || progress) return;
    setDeleteFrom("app");
    setDeleteIds(ids);
  }

  async function checkNow() {
    if (!details) {
      setPretending(true);
      setTimeout(() => {
        setPretending(false);
        toast({ message: "No new emails since the last check." });
      }, 900);
      return;
    }
    const { added, error } = await check();
    if (error) return toast({ message: error, problem: true });
    toast({ message: added ? `${added} new ${added === 1 ? "email" : "emails"} added.` : "No new emails since the last check." });
  }

  async function lookAtSkipped() {
    const ask = ++skippedAsk.current;
    setSkipped("loading");
    const result = await askInbox<SkippedResult>("skipped");
    if (ask === skippedAsk.current) setSkipped(result);
    // Reading them also corrects the number.
    router.refresh();
  }

  /** Changes real emails on the server. Says what went wrong, if anything. */
  async function change(action: (ids: string[]) => Promise<server.InboxChangeResult>, ids: string[]) {
    let error: string | undefined;
    try {
      error = (await action(ids)).error;
    } catch {
      error = "That didn’t work, so nothing changed. Try again in a minute.";
    }
    if (error) toast({ message: error, problem: true });
    return !error;
  }

  async function deleteRealEmails(ids: string[]) {
    setDeleting(true);
    const done = await change(server.removeEmails, ids);
    setDeleting(false);
    setDeleteIds(null);
    if (!done) return;
    setSelected(new Set());
    const one = ids.length === 1;
    toast({
      message: `${one ? "Email" : `${ids.length} emails`} removed from HireSorted. ${one ? "It’s" : "They’re"} still in ${workspace.inbox.email}.`,
      action: { label: "Undo", onClick: () => void change(server.restoreEmails, ids) },
    });
  }

  function deleteEmails(ids: string[], fromMailbox: boolean) {
    const removed = store.removeEmails(ids);
    setSelected((s) => {
      const next = new Set(s);
      for (const id of ids) next.delete(id);
      return next;
    });
    const count = removed.length;
    const what = count === 1 ? "Email" : `${count} emails`;
    // Nothing leaves the mailbox until the Undo message has gone.
    toast({
      message: fromMailbox
        ? `${what} moved to Trash in ${workspace.inbox.email}.`
        : `${what} removed from HireSorted. ${count === 1 ? "It’s" : "They’re"} still in ${workspace.inbox.email}.`,
      action: { label: "Undo", onClick: () => store.restoreEmails(removed) },
    });
  }

  function startImport(ids: string[]) {
    if (ids.length === 0 || progress || !importOn) return;
    if (!chosenJob) {
      setAskJobFor(ids);
      return;
    }
    if (details) void startRealImport(ids, chosenJob.id);
    else runImport(ids, chosenJob.id);
  }

  /** Puts the emails on the import list. The rest happens in the background, on every screen. */
  async function startRealImport(ids: string[], jobId: string) {
    if (startSent.current) return;
    startSent.current = true;
    setStarting(true);
    const { error, nothing } = await imports.startImport(jobId, ids);
    startSent.current = false;
    setStarting(false);
    if (error) return toast({ message: error, problem: true });
    setSelected(new Set());
    if (nothing) {
      toast({ message: ids.length === 1 ? "This email is already imported, or on its way." : "These emails are already imported, or on their way." });
      router.refresh();
    }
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
              {invented || imports.canImport ? <ButtonLink href="/cvs?upload=1">Upload CVs</ButtonLink> : null}
              <ButtonLink href="/settings?section=email" variant="secondary">
                Connect your inbox
              </ButtonLink>
            </div>
          }
        >
          {invented
            ? "You chose to upload CVs yourself for now. Connect your company inbox and CVs arrive here by themselves."
            : "Connect your company inbox and job applications show up here. You can also upload CVs yourself in All CVs."}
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
            <span className="wrap-anywhere font-bold text-ink">{workspace.inbox.email}</span>.{" "}
            {details
              ? "Only emails that look like job applications are listed. Your mailbox isn’t changed."
              : "A CV is read only when you import it."}
          </p>
        </div>
        <Button
          variant="secondary"
          busy={checking || pretending}
          busyLabel="Checking…"
          onClick={checkNow}
        >
          <RefreshIcon width={18} height={18} />
          Check for new emails
        </Button>
      </div>

      {details ? <CheckStatus details={details} checking={checking} onLook={lookAtSkipped} /> : null}

      {aiReady || !invented ? null : (
        <AiKeyNotice>No AI key is added, so CVs can’t be read, scored or imported.</AiKeyNotice>
      )}
      {details && !imports.canImport ? <NoScannerNote /> : null}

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
            {canImport.length !== filtered.length
              ? `, ${canImport.length} with a CV to import`
              : ""}
            .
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
      <ImportPanel />

      {filtered.length === 0 ? (
        <EmptyState
          title={
            anyFilter
              ? "No emails match these filters."
              : !details
                ? "No emails waiting."
                : checking || (!details.lastCheckedAt && !details.problem)
                  ? "Looking for job applications…"
                  : "No job applications here."
          }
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
            : details
              ? "Emails with a CV, or with an open job’s title or code in the subject, show up here."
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
                disabled={filtered.length === 0}
                onChange={() => {
                  setSelected(allSelected ? new Set() : new Set(filtered.map((e) => e.id)));
                }}
              />
              {selectedShown.length ? `${selectedShown.length} selected` : "Select all"}
            </label>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={selectedShown.length === 0 || Boolean(progress)}
                onClick={() => requestDelete(selectedShown.map((e) => e.id))}
              >
                <TrashIcon width={16} height={16} />
                Delete{selectedShown.length ? ` (${selectedShown.length})` : ""}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={canImport.length === 0 || Boolean(progress) || starting || !importOn}
                onClick={() => startImport(canImport.map((e) => e.id))}
              >
                Import all filtered ({canImport.length})
              </Button>
              <Button
                size="sm"
                disabled={selectedImportable.length === 0 || Boolean(progress) || starting || !importOn}
                onClick={() => startImport(selectedImportable.map((e) => e.id))}
              >
                Import selected{selectedImportable.length ? ` (${selectedImportable.length})` : ""}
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
                      onDelete={() => requestDelete([email.id])}
                      deleteDisabled={Boolean(progress)}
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
        real={Boolean(details)}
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
          if (details) void startRealImport(ids, jobId);
          else runImport(ids, jobId);
        }}
      />

      <DeleteEmailsDialog
        emails={deleteIds ? emails.filter((e) => deleteIds.includes(e.id)) : null}
        mailbox={workspace.inbox.email}
        canTrash={canTrash}
        trashLater={Boolean(details)}
        from={deleteFrom}
        onFromChange={setDeleteFrom}
        onClose={() => setDeleteIds(null)}
        busy={deleting}
        onDelete={() => {
          const ids = deleteIds ?? [];
          if (details) return void deleteRealEmails(ids);
          setDeleteIds(null);
          deleteEmails(ids, canTrash && deleteFrom === "mailbox");
        }}
      />

      <SkippedDialog state={skipped} onClose={closeSkipped} />
    </div>
  );
}

const linkButton = "font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen";

/** When the real inbox was last checked, and anything that wasn't read or added. */
function CheckStatus({ details, checking, onLook }: { details: InboxDetails; checking: boolean; onLook: () => void }) {
  const { today } = useStore();
  const clock = useClock(details.lastCheckedAt ?? today.toISOString());
  const { lastCheckedAt, problem, checkedBackTo, skippedFiles, hiddenEmails } = details;
  const day = (iso: string) => formatDaysAgo(clock.daysAgo(iso), clock.today);
  return (
    <div className="-mt-2 flex flex-col gap-1.5 text-[15px] text-muted">
      {problem && !checking ? (
        <p role="alert" className="flex items-start gap-2 text-danger">
          <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
          <span>
            {checkProblem(problem)}{" "}
            {problem === "no-answer" || problem === "broken" || problem === "ours" ? null : (
              <Link href="/settings?section=email" className={linkButton}>
                Open Settings
              </Link>
            )}
          </span>
        </p>
      ) : null}
      <p role="status">
        {checking
          ? lastCheckedAt
            ? "Checking for new emails. You can keep working."
            : "Reading the last 90 days. The first time can take a minute. You can keep working."
          : lastCheckedAt
            ? `Last checked ${formatDaysAgoInSentence(clock.daysAgo(lastCheckedAt), clock.today)} at ${clock.time(lastCheckedAt)}.`
            : "Not checked yet."}
        {checkedBackTo ? ` Checked back to ${day(checkedBackTo)}. Older emails weren’t read.` : ""}
        {hiddenEmails ? ` The newest 1,000 are shown, and ${hiddenEmails} older ${hiddenEmails === 1 ? "one isn’t" : "ones aren’t"}.` : ""}
      </p>
      {skippedFiles > 0 ? (
        <p>
          {skippedFiles === 1 ? "1 email with a file wasn’t added." : `${skippedFiles} emails with files weren’t added.`}{" "}
          <button type="button" onClick={onLook} className={linkButton}>
            Look at {skippedFiles === 1 ? "it" : "them"}
          </button>
        </p>
      ) : null}
    </div>
  );
}

function EmailRow({
  email,
  selected,
  onToggle,
  onDelete,
  deleteDisabled,
  jobCode,
}: {
  email: StoredEmail;
  selected: boolean;
  onToggle: () => void;
  onDelete: () => void;
  deleteDisabled: boolean;
  jobCode?: string;
}) {
  const { today } = useStore();
  const when = email.daysAgo === 0 ? email.time : formatDaysAgo(email.daysAgo, today);
  return (
    <li
      className={`flex gap-3 px-3 py-3 transition-colors sm:px-4 ${selected ? "bg-pen-tint/50" : "hover:bg-mist"}`}
    >
      <div className="flex w-11 shrink-0 justify-center pt-0.5">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          aria-label={`Select the email from ${email.from.name}: ${email.subject}`}
          className="mt-1 size-[18px]"
        />
      </div>
      <div className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5" onClick={onToggle}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate">
            <bdi className="font-bold">{email.from.name}</bdi>
            <bdi className="ml-2 hidden text-sm text-muted sm:inline">{email.from.email}</bdi>
          </p>
          <span className="shrink-0 text-sm tabular-nums text-muted">{when}</span>
        </div>
        <p dir="auto" className="wrap-anywhere text-[15px] text-ink-soft">
          {email.subject}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {email.attachments.map((file, i) => (
            <span
              key={i}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-[13px] text-ink-soft"
            >
              {file.type === "image" ? (
                <ImageFileIcon width={14} height={14} className="shrink-0" />
              ) : (
                <FileIcon width={14} height={14} className="shrink-0" />
              )}
              <bdi className="truncate">{file.name}</bdi>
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
          {email.waiting ? <Badge tone="info">Waiting to be imported</Badge> : null}
          {email.scanned && !email.imported ? <Badge>Scanned. Text recognition is used</Badge> : null}
          {email.duplicateOf && !email.imported ? <Badge tone="info">Already a candidate</Badge> : null}
          {email.match === "possible" && !email.imported && !jobCode ? <Badge>No clear job</Badge> : null}
          <Outcome email={email} />
        </div>
        {email.problem === "link" ? (
          <p className="text-sm text-muted">
            {email.receivedAt
              ? "HireSorted doesn’t open links. Open this email in your mailbox, download the CV and upload it in All CVs."
              : "Open the link in your email, download the CV and upload it."}
          </p>
        ) : null}
        {email.problemFiles?.length ? (
          <ul className="flex flex-col gap-0.5 text-sm text-muted" aria-label="Files that weren’t kept">
            {email.problemFiles.map((file, i) => (
              <li key={i} className="wrap-anywhere">
                {email.attachments.length > 1 ? (
                  <>
                    <bdi>{file.name}</bdi>:{" "}
                  </>
                ) : null}
                {problemText(file)}
              </li>
            ))}
          </ul>
        ) : null}
        {email.outcome === "failed" || email.outcome === "not-cv" || email.outcome === "gone" ? (
          email.receivedAt ? <p className="text-sm text-muted">{OUTCOME_HELP[email.outcome]}</p> : null
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDelete}
        disabled={deleteDisabled}
        aria-label={`Delete the email from ${email.from.name}: ${email.subject}`}
        title="Delete email"
        className="-my-1 -mr-1 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-tint hover:text-danger disabled:pointer-events-none disabled:opacity-40 sm:-mr-2"
      >
        <TrashIcon width={18} height={18} />
      </button>
    </li>
  );
}

/** Asks where to delete emails from, when HR may also move them to the inbox's Trash. */
function DeleteEmailsDialog({
  emails,
  mailbox,
  canTrash,
  trashLater,
  from,
  onFromChange,
  busy,
  onClose,
  onDelete,
}: {
  emails: StoredEmail[] | null;
  mailbox: string;
  /** Off: the email can only leave HireSorted, so there is nothing to choose. */
  canTrash: boolean;
  /** Real inbox: say that Trash comes later. */
  trashLater: boolean;
  from: "app" | "mailbox";
  onFromChange: (from: "app" | "mailbox") => void;
  busy: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const name = useId();
  const count = emails?.length ?? 0;
  const one = count === 1;
  // Only emails that became candidates. Unreadable files and non-CVs made none.
  const imported = emails?.filter((e) => e.outcome === "imported" || e.outcome === "merged").length ?? 0;
  const choices = [
    {
      value: "app" as const,
      title: "HireSorted only",
      text: <>{one ? "It stays" : "They stay"} in <span className="wrap-break-word">{mailbox}</span>.</>,
    },
    {
      value: "mailbox" as const,
      title: (
        <>
          HireSorted and <span className="wrap-break-word">{mailbox}</span>
        </>
      ),
      text: `${one ? "It goes" : "They go"} to the inbox’s Trash. You can get ${one ? "it" : "them"} back from there for 30 days.`,
    },
  ];
  return (
    <Dialog
      open={emails !== null}
      onClose={onClose}
      compact
      title={one ? "Delete this email?" : `Delete ${count} emails?`}
      description={
        one && emails ? (
          <span className="wrap-anywhere">
            From <bdi>{emails[0].from.name}</bdi>: <bdi>{emails[0].subject}</bdi>
          </span>
        ) : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onDelete} busy={busy} busyLabel="Removing…">
            {canTrash && from === "mailbox" ? "Move to Trash" : "Remove from HireSorted"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {canTrash ? (
          <fieldset>
            <legend className="mb-2 font-bold">Delete from</legend>
            <div className="flex flex-col gap-2">
              {choices.map((c) => (
                <label
                  key={c.value}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong px-3.5 py-3 transition-colors hover:border-pencil has-checked:border-pen has-checked:bg-pen-tint/50"
                >
                  <input
                    type="radio"
                    name={name}
                    value={c.value}
                    checked={from === c.value}
                    onChange={() => onFromChange(c.value)}
                    className="mt-0.5 size-[18px] shrink-0 cursor-pointer"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-bold leading-snug">{c.title}</span>
                    <span className="text-[15px] text-muted">{c.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p>
            {one ? "It’s" : "They’re"} removed from HireSorted only. {one ? "It stays" : "They stay"} in{" "}
            <span className="wrap-break-word">{mailbox}</span>.
            {trashLater ? " Moving emails to its Trash is coming later." : ""}
          </p>
        )}
        {imported ? (
          <p className="text-[15px] text-ink-soft">
            {imported === count
              ? one
                ? "The candidate imported from this email stays in HireSorted."
                : "The candidates imported from these emails stay in HireSorted."
              : `${imported} of these emails were imported. Those candidates stay in HireSorted.`}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

const OUTCOME_HELP = {
  failed: "It didn’t work after 3 tries. You can import it again.",
  "not-cv": "None of its files looks like a CV, so nobody was added.",
  gone: "It was deleted or moved in your mailbox, so its CV can’t be downloaded.",
};

function Outcome({ email }: { email: StoredEmail }) {
  switch (email.outcome) {
    case undefined:
      return null;
    case "imported":
      return <Badge tone="neutral">Imported</Badge>;
    case "merged":
      return <Badge tone="info">Added to the existing candidate</Badge>;
    case "not-cv":
      return <Badge>Not a CV. Skipped</Badge>;
    case "gone":
      return <Badge>{OUTCOME_LABEL.gone}</Badge>;
    default:
      return <Badge tone="danger">{OUTCOME_LABEL[email.outcome]}</Badge>;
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
  real,
  ids,
  jobs,
  suggested,
  onClose,
  onChoose,
}: {
  real: boolean;
  ids: string[] | null;
  jobs: { id: string; title: string; code: string }[];
  suggested: string;
  onClose: () => void;
  onChoose: (jobId: string) => void;
}) {
  const { settings } = useStore();
  const open = ids !== null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Import ${ids?.length ?? 0} ${ids?.length === 1 ? "email" : "emails"}`}
      description={
        real
          ? `Each person is added to the job you choose, with the status New. ${settings.ai ? "The AI reads their CVs and scores them next." : "They’re scored once an AI key is added."}`
          : "Each CV is read and scored against the job you choose."
      }
    >
      {open && jobs.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <p>There are no open jobs. Add a job first, then import the CVs for it.</p>
          <ButtonLink href="/jobs">Add a job</ButtonLink>
        </div>
      ) : open ? <ChooseJobForm key={ids.join()} jobs={jobs} suggested={suggested} onCancel={onClose} onChoose={onChoose} /> : null}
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
