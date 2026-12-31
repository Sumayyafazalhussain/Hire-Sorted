"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { AlertIcon, CheckIcon, EditIcon, PencilIcon, PlusIcon, SendIcon, TrashIcon } from "@/components/icons";
import { Badge, EmptyState, Segmented } from "@/components/ui/bits";
import { Button, Spinner } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { SelectField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgo, formatDaysAgoInSentence } from "@/lib/candidates";
import { sourceLabel, templateKindLabels } from "@/lib/emails";
import { DAILY_EMAIL_LIMIT, TODAY, type EmailTemplate, type SentEmail } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { JobOptions } from "../cvs/cvs-view";
import { ComposeDialog, type ComposePreset } from "./compose-dialog";
import { EmailPreview, WithPlaceholders } from "./email-parts";
import { TemplateDialog } from "./template-dialog";

type Tab = "sent" | "templates";
type SourceFilter = "any" | "ai" | "own" | string;

const dateRanges = [
  { value: "all", label: "Any time", days: Infinity },
  { value: "1", label: "Today", days: 1 },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
] as const;

const linkClass = "font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen";

/** Opens "Write email" straight away when a link asks for it, such as from Candidates. */
export function EmailsRoute() {
  const params = useSearchParams();
  const write = params.get("write") === "1";
  const preset: ComposePreset | null = write
    ? {
        job: params.get("job") ?? undefined,
        status: params.get("status"),
        ids: params.get("ids")?.split(",").filter(Boolean),
        templateId: params.get("template"),
      }
    : null;
  return <EmailsView key={params.toString()} linkPreset={preset} />;
}

export function EmailsView({ linkPreset = null }: { linkPreset?: ComposePreset | null }) {
  const store = useStore();
  const { sent, templates, workspace, jobs } = store;
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("sent");
  const [job, setJob] = useState("any");
  const [source, setSource] = useState<SourceFilter>("any");
  const [date, setDate] = useState<(typeof dateRanges)[number]["value"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [compose, setCompose] = useState<ComposePreset | null>(null);
  const [linkDismissed, setLinkDismissed] = useState(false);
  const [editing, setEditing] = useState<EmailTemplate | "new" | null>(null);
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null);

  const connected = workspace.inbox.mode === "connected";
  // A real inbox is connected for reading. Sending from it isn't built yet.
  const later = Boolean(workspace.inbox.details);
  const canWrite = connected && !later;
  const composePreset = compose ?? (linkPreset && canWrite && !linkDismissed ? linkPreset : null);

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setOpenId(null);
      setCompose(null);
      setEditing(null);
      setDeleting(null);
    },
    [],
  );

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const days = dateRanges.find((r) => r.value === date)?.days ?? Infinity;
  const sentToday = sent.filter((s) => s.daysAgo === 0 && s.status !== "failed").length;
  const shown = sent
    .filter(
      (s) =>
        (job === "any" || s.jobId === job) &&
        (source === "any" || (source === "ai" || source === "own" ? s.source === source : s.templateId === source)) &&
        s.daysAgo < days,
    )
    .sort((a, b) => a.daysAgo - b.daysAgo || b.time.localeCompare(a.time) || b.id.localeCompare(a.id));
  const anyFilter = job !== "any" || source !== "any" || date !== "all";
  const failed = sent.filter((s) => s.status === "failed").length;
  const open = sent.find((s) => s.id === openId);

  function closeCompose() {
    setCompose(null);
    if (!linkPreset || linkDismissed) return;
    setLinkDismissed(true);
    window.history.replaceState(null, "", "/emails");
  }

  function startCompose(preset: ComposePreset = {}) {
    setCompose(preset);
  }

  function removeTemplate(t: EmailTemplate) {
    const removed = store.deleteTemplate(t.id);
    setDeleting(null);
    if (!removed) return;
    toast({
      message: `Template “${t.name}” deleted.`,
      action: { label: "Undo", onClick: () => store.restoreTemplate(removed.template, removed.index) },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] font-bold leading-tight">Emails</h1>
          <p className="mt-1 text-muted">
            {connected ? (
              <>
                Emails {later ? "will go" : "go"} from{" "}
                <span className="break-all text-ink">{workspace.inbox.email}</span>. Replies come to that inbox.
              </>
            ) : (
              "Write to candidates and keep the words you use often."
            )}
          </p>
        </div>
        <div className="flex items-center gap-3 max-sm:w-full">
          {later ? <Badge>Coming later</Badge> : null}
          <Button onClick={() => startCompose()} disabled={!canWrite} className="max-sm:flex-1">
            <SendIcon width={18} height={18} />
            Write email
          </Button>
        </div>
      </div>

      {!connected ? (
        <div role="note" className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
          <p className="flex gap-3 text-[15px]">
            <AlertIcon className="mt-0.5 shrink-0 text-muted" />
            <span>
              Emails go from your company inbox, so replies reach you. Connect it to write to candidates.
            </span>
          </p>
          <Link href="/settings?section=email" className={`${linkClass} shrink-0`}>
            Connect your inbox
          </Link>
        </div>
      ) : later ? null : (
        <p className="-mt-2 text-sm text-muted">
          Today: {sentToday} of {DAILY_EMAIL_LIMIT} emails sent. The limit keeps your company email from being marked as
          spam.
        </p>
      )}

      <Segmented
        label="Show"
        value={tab}
        onChange={setTab}
        options={[
          { value: "sent", label: "Sent", count: sent.length },
          { value: "templates", label: "Templates", count: templates.length },
        ]}
      />

      {/* Both stay mounted so filters are kept when you switch. */}
      <section hidden={tab !== "sent"} aria-label="Sent emails" className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SelectField label="Job" value={job} onChange={(e) => setJob(e.target.value)} className="col-span-2 sm:col-span-1">
            <option value="any">Any job</option>
            <JobOptions jobs={jobs} />
          </SelectField>
          <SelectField label="Written with" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="any">Anything</option>
            <optgroup label="Templates">
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
            <option value="ai">AI draft</option>
            <option value="own">Written by you</option>
          </SelectField>
          <SelectField label="Sent" value={date} onChange={(e) => setDate(e.target.value as typeof date)}>
            {dateRanges.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p role="status" className="text-[15px] text-muted">
            {shown.length} {shown.length === 1 ? "email" : "emails"}
            {failed ? `. ${failed} not delivered` : ""}
          </p>
          {anyFilter ? (
            <button
              type="button"
              onClick={() => {
                setJob("any");
                setSource("any");
                setDate("all");
              }}
              className={`${linkClass} min-h-9 text-[15px]`}
            >
              Clear filters
            </button>
          ) : null}
        </div>

        {sent.length === 0 ? (
          <EmptyState
            title="No emails sent yet"
            action={
              canWrite ? (
                <Button variant="secondary" onClick={() => startCompose()}>
                  Write your first email
                </Button>
              ) : null
            }
          >
            Emails you send to candidates show here, with whether they were delivered.
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState
            title="No emails match these filters"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setJob("any");
                  setSource("any");
                  setDate("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper">
            <li
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_minmax(0,0.9fr)_9rem] gap-4 border-b border-line bg-mist px-5 py-3 text-sm text-muted lg:grid"
            >
              <span>To</span>
              <span>Email</span>
              <span>Written with</span>
              <span>Sent</span>
            </li>
            {shown.map((s) => (
              <SentRow
                key={s.id}
                email={s}
                jobCode={jobById.get(s.jobId)?.code ?? "Job deleted"}
                written={sourceLabel(s.source, s.templateId ? templateById.get(s.templateId) : undefined)}
                canSend={canWrite}
                onOpen={() => setOpenId(s.id)}
                onCancel={() => {
                  store.cancelEmails([s.id]);
                  toast({ message: `Email to ${s.to.name} cancelled. It was not sent.` });
                }}
                onRetry={() => {
                  store.retryEmail(s.id);
                  toast({ message: `Sending again to ${s.to.name}…` });
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section hidden={tab !== "templates"} aria-label="Templates" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-[15px] text-muted">
            Words you send often. Details in blue, such as First name, are filled in for each candidate.
          </p>
          <Button variant="secondary" onClick={() => setEditing("new")} className="max-sm:w-full">
            <PlusIcon width={18} height={18} />
            New template
          </Button>
        </div>
        <ul className="grid gap-4 lg:grid-cols-2">
          {templates.map((t) => {
            const uses = sent.filter((s) => s.templateId === t.id).length;
            return (
              <li key={t.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <h2 className="text-[17px] font-bold">{t.name}</h2>
                  {t.builtIn ? <Badge>Comes with HireSorted</Badge> : null}
                </div>
                <p className="-mt-2 text-sm text-muted">
                  {templateKindLabels[t.kind]}. {uses ? `Used ${uses} ${uses === 1 ? "time" : "times"}` : "Not used yet"}.
                  Changed {formatDaysAgoInSentence(t.editedDaysAgo, TODAY)}.
                </p>
                <div className="flex flex-col gap-1 rounded-xl bg-mist p-3">
                  <p className="text-[15px] font-bold">
                    <WithPlaceholders text={t.subject} />
                  </p>
                  <p className="line-clamp-4 whitespace-pre-line font-serif text-[15.5px] leading-relaxed text-ink-soft">
                    <WithPlaceholders text={t.body} />
                  </p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button size="sm" onClick={() => startCompose({ templateId: t.id })} disabled={!canWrite}>
                    <SendIcon width={16} height={16} />
                    Use
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditing(t)}>
                    <EditIcon width={16} height={16} />
                    Edit
                  </Button>
                  {!t.builtIn ? (
                    <Button size="sm" variant="danger" onClick={() => setDeleting(t)}>
                      <TrashIcon width={16} height={16} />
                      Delete
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Dialog
        open={Boolean(open)}
        onClose={() => setOpenId(null)}
        wide
        title={open ? `Email to ${open.to.name}` : ""}
        description={
          open
            ? `${jobById.get(open.jobId)?.title ?? "Job since deleted"}. Sent ${formatDaysAgoInSentence(open.daysAgo, TODAY)} at ${open.time}.`
            : undefined
        }
      >
        {open ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <DeliveryStatus email={open} />
              <span className="text-sm text-muted">
                {open.source === "ai" ? (
                  <span className="inline-flex items-center gap-1 text-pencil">
                    <PencilIcon width={14} height={14} />
                    Written from an AI draft
                  </span>
                ) : (
                  sourceLabel(open.source, open.templateId ? templateById.get(open.templateId) : undefined)
                )}
              </span>
            </div>
            <EmailPreview
              from={workspace.inbox.email}
              to={`${open.to.name} <${open.to.email}>`}
              subject={open.subject}
              body={open.body}
            />
            {open.status === "failed" ? (
              <div className="flex flex-col gap-3 rounded-xl bg-danger-tint p-4 text-[15px] sm:flex-row sm:items-center sm:justify-between">
                {canWrite ? (
                  <>
                    <p>The email server turned this one away. Check the address, then try again.</p>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        store.retryEmail(open.id);
                        toast({ message: `Sending again to ${open.to.name}…` });
                      }}
                    >
                      Try again
                    </Button>
                  </>
                ) : (
                  <p>
                    The email server turned this one away.{" "}
                    <Link href="/settings?section=email" className={linkClass}>
                      Connect your inbox
                    </Link>{" "}
                    to try again.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <ComposeDialog
        open={Boolean(composePreset)}
        preset={composePreset}
        onClose={closeCompose}
        onSent={() => setTab("sent")}
      />

      <TemplateDialog
        open={editing !== null}
        template={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete “${deleting.name}”?` : ""}
        confirmLabel="Delete template"
        danger
        onConfirm={() => deleting && removeTemplate(deleting)}
        onCancel={() => setDeleting(null)}
      >
        <p>Emails already sent with it stay in Sent.</p>
      </ConfirmDialog>
    </div>
  );
}

function DeliveryStatus({ email }: { email: SentEmail }) {
  if (email.status === "sending")
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted">
        <Spinner className="size-3.5" />
        Sending
      </span>
    );
  if (email.status === "failed")
    return (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-danger">
        <AlertIcon width={14} height={14} />
        Not delivered
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-soft">
      <CheckIcon width={14} height={14} className="text-status-hired" />
      Sent
    </span>
  );
}

function SentRow({
  email: s,
  jobCode,
  written,
  canSend,
  onOpen,
  onCancel,
  onRetry,
}: {
  email: SentEmail;
  jobCode?: string;
  written: string;
  canSend: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onRetry: () => void;
}) {
  return (
    <li className="relative grid gap-x-4 gap-y-1 border-b border-line-soft px-4 py-3.5 transition-colors last:border-b-0 hover:bg-mist md:px-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_minmax(0,0.9fr)_9rem] lg:items-start">
      <div className="flex min-w-0 items-baseline justify-between gap-3 lg:block">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 truncate text-left font-bold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-pen"
        >
          {s.to.name}
        </button>
        <span className="shrink-0 text-sm text-muted lg:hidden">
          {formatDaysAgo(s.daysAgo, TODAY)}, {s.time}
        </span>
        {jobCode ? <p className="hidden text-sm text-muted lg:block">{jobCode}</p> : null}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[15px]">{s.subject}</p>
        <p className="truncate text-sm text-muted">{s.body.replace(/\s+/g, " ")}</p>
      </div>
      <p className="text-sm text-muted">
        <span className="lg:hidden">{jobCode ? `${jobCode}. ` : ""}</span>
        {s.source === "ai" ? (
          <span className="inline-flex items-center gap-1 text-pencil">
            <PencilIcon width={13} height={13} />
            AI draft
          </span>
        ) : (
          written
        )}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:flex-col lg:items-start lg:justify-start">
        <span className="hidden text-sm text-muted lg:inline">
          {formatDaysAgo(s.daysAgo, TODAY)}, {s.time}
        </span>
        <DeliveryStatus email={s} />
        {s.status === "sending" ? (
          <button type="button" onClick={onCancel} className={`${linkClass} relative z-10 min-h-9 text-sm`}>
            Cancel
          </button>
        ) : s.status === "failed" && canSend ? (
          <button type="button" onClick={onRetry} className={`${linkClass} relative z-10 min-h-9 text-sm`}>
            Try again
          </button>
        ) : null}
      </div>
    </li>
  );
}
