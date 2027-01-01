"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AiKeyNotice, useAiReady } from "@/components/ai-key-notice";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, PencilIcon, SendIcon } from "@/components/icons";
import { StatusBadge } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField, TextArea, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgoInSentence, statusLabels } from "@/lib/candidates";
import { fillIn, placeholderError, templateForStatus, valuesFor, writeEmailDraft } from "@/lib/emails";
import { DAILY_EMAIL_LIMIT, TODAY, type CandidateStatus, type EmailSource } from "@/lib/fake-data";
import { useStore, type NewEmail } from "@/lib/store";
import { JobOptions } from "../cvs/cvs-view";
import { EmailPreview, PlaceholderButtons, insertAtCursor } from "./email-parts";

export type ComposePreset = {
  job?: string;
  status?: string | null;
  /** Exactly these candidates, for example from the Candidates screen. */
  ids?: string[];
  templateId?: string | null;
};

type Step = 1 | 2 | 3;
const stepNames = ["Candidates", "Message", "Preview and send"];
const statuses = Object.keys(statusLabels) as CandidateStatus[];

/** Write to candidates: choose who, write the message, check it, then send. */
export function ComposeDialog({
  open,
  preset,
  onClose,
  onSent,
}: {
  open: boolean;
  preset: ComposePreset | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  return (
    <Dialog open={open} onClose={requestClose} wide title="Write email">
      {open ? (
        <Compose
          preset={preset}
          onDirty={setDirty}
          onCancel={requestClose}
          onSent={() => {
            setDirty(false);
            onClose();
            onSent();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard this email?"
        confirmLabel="Discard email"
        danger
        onConfirm={() => {
          setConfirmDiscard(false);
          setDirty(false);
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      >
        <p>Nothing has been sent. The candidates you chose and the message are cleared.</p>
      </ConfirmDialog>
    </Dialog>
  );
}

function Compose({
  preset,
  onDirty,
  onCancel,
  onSent,
}: {
  preset: ComposePreset | null;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onSent: () => void;
}) {
  const store = useStore();
  const { jobs, applications, templates, workspace, user, sent } = store;
  const toast = useToast();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastField = useRef<"subject" | "body">("body");
  const ids = useId();

  const startTemplate =
    templates.find((t) => t.id === preset?.templateId) ?? templateForStatus(templates, preset?.status ?? null);
  const [step, setStep] = useState<Step>(1);
  const [job, setJob] = useState(preset?.job && jobs.some((j) => j.id === preset.job) ? preset.job : "any");
  const [status, setStatus] = useState<"any" | CandidateStatus>(
    statuses.includes(preset?.status as CandidateStatus) ? (preset?.status as CandidateStatus) : startTemplate && startTemplate.kind !== "other" ? startTemplate.kind : "any",
  );
  const [selected, setSelected] = useState<Set<string>>(() => {
    if (preset?.ids?.length) return new Set(preset.ids);
    // Nobody is chosen until you choose, unless a link asks for a status.
    if (!preset?.status) return new Set();
    return new Set(
      applications
        .filter((a) => (preset.job ? a.jobId === preset.job : true) && (preset.status ? a.status === preset.status : true))
        .map((a) => a.id),
    );
  });
  const [templateId, setTemplateId] = useState(startTemplate?.id ?? "");
  const [subject, setSubject] = useState(startTemplate?.subject ?? "");
  const [body, setBody] = useState(startTemplate?.body ?? "");
  const [aiUsed, setAiUsed] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  // Real drafts come later. Until then, only the invented data has pretend ones.
  const hasKey = useAiReady();
  const aiReady = store.invented && hasKey;
  const [aiRequest, setAiRequest] = useState("");
  const [aiError, setAiError] = useState<string>();
  const [aiWriting, setAiWriting] = useState(false);
  const [draft, setDraft] = useState<{ subject: string; body: string } | null>(null);
  const [errors, setErrors] = useState<{ recipients?: string; subject?: string; body?: string; placeholders?: string; limit?: string }>({});
  const [previewIndex, setPreviewIndex] = useState(0);
  const [sending, setSending] = useState(false);

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const list = applications
    .filter((a) => (job === "any" || a.jobId === job) && (status === "any" || a.status === status))
    .sort((a, b) => a.name.localeCompare(b.name));
  const chosen = list.filter((a) => selected.has(a.id));
  const allChosen = list.length > 0 && chosen.length === list.length;
  const sentToday = sent.filter((s) => s.daysAgo === 0 && s.status !== "failed").length;
  const left = Math.max(0, DAILY_EMAIL_LIMIT - sentToday);
  const source: EmailSource = templateId ? "template" : aiUsed ? "ai" : "own";
  const template = templates.find((t) => t.id === templateId);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = chosen.length > 0 && !allChosen;
  }, [chosen.length, allChosen]);

  function goTo(next: Step) {
    setStep(next);
    setErrors({});
    // Announce the new step and start at its top.
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function toggle(id: string) {
    onDirty(true);
    setErrors((e) => ({ ...e, recipients: undefined }));
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function chooseTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (t) {
      setSubject(t.subject);
      setBody(t.body);
      setAiUsed(false);
    }
    onDirty(true);
    setErrors({});
  }

  function edit(field: "subject" | "body", value: string) {
    if (field === "subject") setSubject(value);
    else setBody(value);
    onDirty(true);
    setErrors((e) => ({ ...e, [field]: undefined, placeholders: undefined }));
  }

  function insert(key: string) {
    const token = `{${key}}`;
    if (lastField.current === "subject") insertAtCursor(subjectRef, subject, token, (v) => edit("subject", v));
    else insertAtCursor(bodyRef, body, token, (v) => edit("body", v));
  }

  function writeDraft() {
    if (!aiRequest.trim()) {
      setAiError("Tell the AI what the email should say.");
      return;
    }
    setAiWriting(true);
    setDraft(null);
    // Pretend the AI takes a moment.
    setTimeout(() => {
      setDraft(writeEmailDraft(aiRequest));
      setAiWriting(false);
    }, 900);
  }

  function next() {
    if (step === 1) {
      if (chosen.length === 0) {
        setErrors({ recipients: "Choose at least one candidate." });
        return;
      }
      goTo(2);
      return;
    }
    if (step === 2) {
      const found = {
        subject: subject.trim() ? undefined : "Write a subject line, or choose a template.",
        body: body.trim() ? undefined : "Write the message, or choose a template.",
        placeholders: placeholderError(subject, body),
      };
      setErrors(found);
      if (found.subject) return subjectRef.current?.focus();
      if (found.body || found.placeholders) return bodyRef.current?.focus();
      setPreviewIndex(0);
      goTo(3);
    }
  }

  function send() {
    if (chosen.length > left) {
      setErrors({ limit: `You can send ${left} more ${left === 1 ? "email" : "emails"} today. Choose fewer candidates, or send the rest tomorrow.` });
      return;
    }
    setSending(true);
    const emails: NewEmail[] = chosen.map((a) => {
      const values = valuesFor(a, jobById.get(a.jobId), workspace.name, user.name);
      return {
        applicationId: a.id,
        to: { name: a.name, email: a.email },
        jobId: a.jobId,
        templateId: templateId || null,
        source,
        subject: fillIn(subject.trim(), values),
        body: fillIn(body.trim(), values),
      };
    });
    const queued = store.sendEmails(emails);
    toast({
      message: `Sending ${queued.length} ${queued.length === 1 ? "email" : "emails"}…`,
      action: { label: "Undo", onClick: () => store.cancelEmails(queued) },
    });
    onSent();
  }

  const previewApp = chosen[Math.min(previewIndex, chosen.length - 1)];
  const previewValues = previewApp ? valuesFor(previewApp, jobById.get(previewApp.jobId), workspace.name, user.name) : null;
  const alreadySent = chosen.filter((a) =>
    sent.some((s) => s.applicationId === a.id && s.status !== "failed" && (templateId ? s.templateId === templateId : false)),
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Which step, and how many there are. */}
      <div>
        <p className="text-sm text-muted">
          Step {step} of 3<span className="sr-only">: {stepNames[step - 1]}</span>
        </p>
        <ol className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
          {stepNames.map((name, i) => (
            <li key={name} className="flex flex-col gap-1.5">
              <span className={`h-1.5 rounded-full transition-colors duration-300 ${i < step ? "bg-pen" : "bg-line"}`} />
              <span className={`text-sm ${i + 1 === step ? "font-bold text-ink" : "text-muted"}`}>{name}</span>
            </li>
          ))}
        </ol>
      </div>

      {step === 1 ? (
        <section aria-labelledby={`${ids}-h`} className="flex flex-col gap-4">
          <h3 id={`${ids}-h`} ref={headingRef} tabIndex={-1} className="text-[19px] font-bold outline-none">
            Who is this email for?
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="Job" value={job} onChange={(e) => setJob(e.target.value)}>
              <option value="any">All jobs</option>
              <JobOptions jobs={jobs} />
            </SelectField>
            <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="any">Any status</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {statusLabels[s]}
                </option>
              ))}
            </SelectField>
          </div>

          {list.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong p-4 text-[15px] text-muted">
              No candidates with this job and status. Choose another status, or All jobs.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    className="size-[18px]"
                    checked={allChosen}
                    onChange={() => {
                      onDirty(true);
                      setErrors({});
                      setSelected((s) => {
                        const next = new Set(s);
                        for (const a of list) {
                          if (allChosen) next.delete(a.id);
                          else next.add(a.id);
                        }
                        return next;
                      });
                    }}
                  />
                  Select all
                </label>
                <p role="status" className="text-[15px] text-muted">
                  {chosen.length} of {list.length} chosen
                </p>
              </div>
              <ul className="flex max-h-[22rem] flex-col divide-y divide-line-soft overflow-y-auto rounded-xl border border-line">
                {list.map((a) => {
                  const last = sent.find((s) => s.applicationId === a.id && s.status !== "failed");
                  return (
                    <li key={a.id}>
                      <label
                        className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors ${
                          selected.has(a.id) ? "bg-pen-tint/50" : "hover:bg-mist"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected.has(a.id)}
                          onChange={() => toggle(a.id)}
                          className="mt-1 size-[18px] shrink-0"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <span className="font-bold">{a.name}</span>
                            <span className="text-sm text-muted">{jobById.get(a.jobId)?.code}</span>
                          </span>
                          <span className="truncate text-sm text-muted">{a.email}</span>
                          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <StatusBadge status={a.status} />
                            {last ? (
                              <span className="text-sm text-muted">Emailed {formatDaysAgoInSentence(last.daysAgo, TODAY)}</span>
                            ) : null}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {errors.recipients ? <FieldError>{errors.recipients}</FieldError> : null}
        </section>
      ) : null}

      {step === 2 ? (
        <section aria-labelledby={`${ids}-h`} className="flex flex-col gap-4">
          <h3 id={`${ids}-h`} ref={headingRef} tabIndex={-1} className="text-[19px] font-bold outline-none">
            Write the message for {chosen.length} {chosen.length === 1 ? "candidate" : "candidates"}
          </h3>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <SelectField label="Start from a template" value={templateId} onChange={(e) => chooseTemplate(e.target.value)} className="flex-1">
              <option value="">No template</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </SelectField>
            {!aiOpen && aiReady ? (
              <Button variant="secondary" onClick={() => setAiOpen(true)}>
                <PencilIcon width={16} height={16} />
                Draft with AI
              </Button>
            ) : null}
          </div>
          {aiReady ? null : store.invented ? (
            <AiKeyNotice small>To draft emails with AI, add a key first.</AiKeyNotice>
          ) : (
            <p className="text-sm text-muted">Drafting emails with AI is coming later.</p>
          )}

          {aiOpen ? (
            <section aria-label="Draft with AI" className="toast-in flex flex-col gap-3 rounded-xl border border-line bg-mist p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="flex items-center gap-2 font-bold">
                  <PencilIcon width={18} height={18} className="text-pencil" />
                  Draft with AI
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAiOpen(false);
                    setDraft(null);
                  }}
                  aria-label="Close Draft with AI"
                  className="-m-2 flex size-9 items-center justify-center rounded-lg text-muted hover:bg-desk hover:text-ink"
                >
                  <CloseIcon width={16} height={16} />
                </button>
              </div>
              <TextField
                label="What should the email say?"
                placeholder="For example, ask for their salary expectations and notice period"
                value={aiRequest}
                onChange={(e) => {
                  setAiRequest(e.target.value);
                  setAiError(undefined);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    writeDraft();
                  }
                }}
                error={aiError}
                hint="The draft uses each candidate’s name and job. Nothing changes below until you use it."
              />
              <Button variant="secondary" className="self-start" onClick={writeDraft} busy={aiWriting} busyLabel="Writing the draft…">
                {draft ? "Write it again" : "Write draft"}
              </Button>
              {draft ? (
                <div className="toast-in flex flex-col gap-3 rounded-xl border border-line bg-paper p-4">
                  <p className="text-sm text-pencil">AI draft. Check it before you use it.</p>
                  <p className="font-bold">{fillIn(draft.subject, valuesFor(chosen[0], jobById.get(chosen[0]?.jobId ?? ""), workspace.name, user.name))}</p>
                  <p className="whitespace-pre-wrap font-serif text-[16px] leading-relaxed">
                    {fillIn(draft.body, valuesFor(chosen[0], jobById.get(chosen[0]?.jobId ?? ""), workspace.name, user.name))}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => {
                        setSubject(draft.subject);
                        setBody(draft.body);
                        setTemplateId("");
                        setAiUsed(true);
                        setDraft(null);
                        setAiOpen(false);
                        onDirty(true);
                        setErrors({});
                      }}
                    >
                      Use this draft
                    </Button>
                    <Button variant="quiet" onClick={() => setDraft(null)}>
                      Discard
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          <PlaceholderButtons onInsert={insert} />
          <TextField
            ref={subjectRef}
            label="Subject"
            value={subject}
            onFocus={() => (lastField.current = "subject")}
            onChange={(e) => edit("subject", e.target.value)}
            error={errors.subject}
          />
          <TextArea
            ref={bodyRef}
            label="Message"
            rows={11}
            value={body}
            onFocus={() => (lastField.current = "body")}
            onChange={(e) => edit("body", e.target.value)}
            error={errors.body}
            className="font-serif text-[16.5px]"
          />
          {errors.placeholders ? <FieldError>{errors.placeholders}</FieldError> : null}
          <p className="text-sm text-muted">
            {source === "template"
              ? `From the template “${template?.name}”. Changes here don’t change the template.`
              : source === "ai"
                ? "From an AI draft. Check every line before you send."
                : "Written by you."}
          </p>
        </section>
      ) : null}

      {step === 3 && previewApp && previewValues ? (
        <section aria-labelledby={`${ids}-h`} className="flex flex-col gap-4">
          <h3 id={`${ids}-h`} ref={headingRef} tabIndex={-1} className="text-[19px] font-bold outline-none">
            Check the email before it goes
          </h3>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px]">
              Preview for <span className="font-bold">{previewApp.name}</span>
            </p>
            {chosen.length > 1 ? (
              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={previewIndex <= 0}
                  onClick={() => setPreviewIndex((i) => i - 1)}
                  aria-label="Previous candidate"
                >
                  <ChevronLeftIcon width={18} height={18} />
                </Button>
                <span className="min-w-16 text-center text-sm tabular-nums text-muted">
                  {previewIndex + 1} of {chosen.length}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={previewIndex >= chosen.length - 1}
                  onClick={() => setPreviewIndex((i) => i + 1)}
                  aria-label="Next candidate"
                >
                  <ChevronRightIcon width={18} height={18} />
                </Button>
              </div>
            ) : null}
          </div>
          <EmailPreview
            from={workspace.inbox.email}
            to={`${previewApp.name} <${previewApp.email}>`}
            subject={fillIn(subject.trim(), previewValues)}
            body={fillIn(body.trim(), previewValues)}
          />
          <div className="flex flex-col gap-1.5 rounded-xl bg-mist p-4 text-[15px]">
            <p>
              <span className="font-bold">
                {chosen.length} {chosen.length === 1 ? "email" : "emails"}
              </span>{" "}
              will go out from {workspace.inbox.email}, one every few seconds. Replies come to that inbox.
            </p>
            <p className="text-muted">
              You can send {left} more {left === 1 ? "email" : "emails"} today.
            </p>
            {alreadySent.length ? (
              <p className="text-ink-soft">
                {alreadySent.map((a) => a.name).join(", ")} already got “{template?.name}”. They will get it again.
              </p>
            ) : null}
          </div>
          {errors.limit ? <FieldError>{errors.limit}</FieldError> : null}
        </section>
      ) : null}

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:flex-row sm:items-center sm:justify-end sm:px-6">
        {step === 1 ? (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => goTo((step - 1) as Step)}>
            Back
          </Button>
        )}
        {step < 3 ? (
          <Button onClick={next}>{step === 1 ? "Next: write the message" : "Next: preview"}</Button>
        ) : (
          <Button onClick={send} busy={sending} busyLabel="Sending…">
            <SendIcon width={18} height={18} />
            Send {chosen.length} {chosen.length === 1 ? "email" : "emails"}
          </Button>
        )}
      </div>
    </div>
  );
}
