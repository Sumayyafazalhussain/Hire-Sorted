"use client";

import { useId, useRef, useState, useTransition, type FormEvent, type Ref } from "react";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/icons";
import { Badge } from "@/components/ui/bits";
import { Button, linkClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, TextArea, TextField } from "@/components/ui/fields";
import type { Job, RequirementKind } from "@/lib/fake-data";
import {
  checkJob,
  checkRequirement,
  checkRoomFor,
  CODE_TAKEN,
  freeCodeLike,
  suggestCode,
  type JobErrors,
  type JobField,
  type JobValues,
} from "@/lib/job-rules";
import type { SaveJobResult } from "./actions";

type Form = {
  title: string;
  code: string;
  city: string;
  min: string;
  max: string;
  description: string;
  must: { id: string; label: string }[];
  nice: { id: string; label: string }[];
};

const cities = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Remote"];

function toForm(job: Job | null): Form {
  if (!job) {
    return { title: "", code: "", city: "", min: "", max: "", description: "", must: [], nice: [] };
  }
  return {
    title: job.title,
    code: job.code,
    city: job.city,
    min: String(job.experience.min),
    max: String(job.experience.max),
    description: job.description,
    must: job.requirements.filter((r) => r.kind === "must").map(({ id, label }) => ({ id, label })),
    nice: job.requirements.filter((r) => r.kind === "nice").map(({ id, label }) => ({ id, label })),
  };
}

/**
 * A new job's id. Made here, once, so that saving twice can't add two jobs.
 * crypto.randomUUID() is missing when the app is opened on a phone through
 * the computer's address while developing, so the parts are put together here.
 */
function newJobId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** Tells requirements apart in the form. The database gives new ones their real id. */
function newId(label: string) {
  return `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** What the form hands over to be saved. */
export type JobToSave = { id: string; isNew: boolean; values: JobValues };

export function JobDialog({
  open,
  job,
  jobs,
  onClose,
  onSave,
}: {
  open: boolean;
  /** The job to edit, or null to add one. */
  job: Job | null;
  /** Every job in the workspace, to keep the codes apart. */
  jobs: Job[];
  onClose: () => void;
  /** Saves the job. The form stays open and shows what's wrong if it fails. */
  onSave: (job: JobToSave) => Promise<SaveJobResult>;
}) {
  const [saving, startSaving] = useTransition();
  // Two clicks in the same instant both come before `saving` is set. A second
  // save could answer late and close a window that was opened since.
  const sending = useRef(false);
  // Wait for the answer before closing, so a failed save never goes unseen.
  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      wide
      title={job ? "Edit job" : "Add a job"}
      description={
        job
          ? "Changes to the requirements update every candidate’s score for this job."
          : "Candidates for this job are ranked against the requirements you add here."
      }
    >
      {/* A new form each time the dialog opens, so it starts fresh. */}
      {open ? (
        <JobForm
          key={job?.id ?? "new"}
          job={job}
          jobs={jobs}
          saving={saving}
          onCancel={close}
          onSave={(toSave, onResult) => {
            if (sending.current) return;
            sending.current = true;
            startSaving(async () => {
              try {
                onResult(await onSave(toSave));
              } finally {
                sending.current = false;
              }
            });
          }}
        />
      ) : null}
    </Dialog>
  );
}

function JobForm({
  job,
  jobs,
  saving,
  onCancel,
  onSave,
}: {
  job: Job | null;
  jobs: Job[];
  saving: boolean;
  onCancel: () => void;
  onSave: (job: JobToSave, onResult: (result: SaveJobResult) => void) => void;
}) {
  const formId = useId();
  const [id] = useState(() => job?.id ?? newJobId());
  // Not this job's own code. A new job can be in the list already, if it was
  // saved but the answer got lost on the way back.
  const codesInUse = jobs.filter((other) => other.id !== id).map((other) => other.code);
  const [form, setForm] = useState<Form>(() => toForm(job));
  const [codeTouched, setCodeTouched] = useState(Boolean(job));
  const [errors, setErrors] = useState<JobErrors>({});
  const [formError, setFormError] = useState<string>();
  const [freeCode, setFreeCode] = useState<string>();

  const titleRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const minRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const mustRef = useRef<HTMLInputElement>(null);
  const niceRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof Form>(field: K, value: Form[K]) {
    setForm((f) => {
      const next = { ...f, [field]: value };
      // Suggest a code from the title until HR types their own.
      if (field === "title" && !codeTouched) next.code = value ? suggestCode(value as string, codesInUse) : "";
      return next;
    });
    const key: JobField = field === "min" || field === "max" ? "years" : field;
    // The title can change the code too, so an old message about it goes.
    const cleared: JobErrors = { [key]: undefined, ...(field === "title" && !codeTouched ? { code: undefined } : {}) };
    setErrors((e) => ({ ...e, ...cleared }));
    if ("code" in cleared) setFreeCode(undefined);
    setFormError(undefined);
  }

  function chooseCode(code: string) {
    setCodeTouched(true);
    update("code", code);
  }

  function showErrors(found: JobErrors, free?: string) {
    setErrors(found);
    setFreeCode(free);
    const refs = {
      title: titleRef,
      city: cityRef,
      code: codeRef,
      years: minRef,
      description: descriptionRef,
      must: mustRef,
      nice: niceRef,
    };
    const first = (Object.keys(refs) as JobField[]).find((field) => found[field]);
    if (first) refs[first].current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError(undefined);
    const { values, errors: found } = checkJob(form);
    if (found) return showErrors(found);
    if (codesInUse.includes(values.code)) {
      return showErrors({ code: CODE_TAKEN }, freeCodeLike(values.code, codesInUse));
    }

    onSave({ id, isNew: !job, values }, (result) => {
      if (result.saved) return;
      showErrors(result.errors ?? {}, result.freeCode);
      setFormError(result.error);
    });
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <TextField
          ref={titleRef}
          label="Job title"
          placeholder="For example, Graphic Designer"
          value={form.title}
          onChange={(e) => update("title", e.target.value)}
          error={errors.title}
        />
        <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">
          <PencilIcon width={16} height={16} className="shrink-0" />
          Draft with AI
          <Badge>Coming later</Badge>
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          ref={cityRef}
          label="City"
          list={`${formId}-cities`}
          placeholder="For example, Lahore"
          value={form.city}
          onChange={(e) => update("city", e.target.value)}
          error={errors.city}
        />
        <datalist id={`${formId}-cities`}>
          {cities.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="flex flex-col gap-1.5">
          <TextField
            ref={codeRef}
            label="Job code"
            value={form.code}
            onChange={(e) => chooseCode(e.target.value.toUpperCase())}
            hint="Ask applicants to put it in the email subject. It makes matching more reliable."
            error={errors.code}
            className="uppercase"
          />
          {freeCode ? (
            <button
              type="button"
              onClick={() => {
                chooseCode(freeCode);
                codeRef.current?.focus();
              }}
              className={`min-h-9 self-start text-left text-[15px] ${linkClass}`}
            >
              Use {freeCode}
            </button>
          ) : null}
        </div>
      </div>

      <fieldset className="flex flex-col gap-1.5" aria-describedby={errors.years ? `${formId}-years-error` : undefined}>
        <legend className="mb-1.5 text-[15px] font-bold">Years of experience</legend>
        <div className="flex items-center gap-3">
          <YearsInput inputRef={minRef} label="Fewest years" value={form.min} invalid={Boolean(errors.years)} onChange={(v) => update("min", v)} />
          <span className="text-muted">to</span>
          <YearsInput label="Most years" value={form.max} invalid={Boolean(errors.years)} onChange={(v) => update("max", v)} />
          <span className="text-muted">years</span>
        </div>
        {errors.years ? <FieldError id={`${formId}-years-error`}>{errors.years}</FieldError> : null}
      </fieldset>

      <TextArea
        ref={descriptionRef}
        label="Description"
        rows={5}
        value={form.description}
        onChange={(e) => update("description", e.target.value)}
        error={errors.description}
      />

      <RequirementList
        kind="must"
        title="Must-haves"
        hint="A candidate missing one can’t be labelled higher than Partial."
        addLabel="Add a must-have"
        inputRef={mustRef}
        items={form.must}
        error={errors.must}
        onChange={(items) => update("must", items)}
      />
      <RequirementList
        kind="nice"
        title="Nice-to-haves"
        hint="These raise the score but are not required."
        addLabel="Add a nice-to-have"
        inputRef={niceRef}
        items={form.nice}
        error={errors.nice}
        onChange={(items) => update("nice", items)}
      />

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col gap-3 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:px-6">
        {formError ? (
          <div role="alert" className="sm:self-end">
            <FieldError>{formError}</FieldError>
          </div>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" busy={saving} busyLabel="Saving…">
            {job ? "Save changes" : "Add job"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function YearsInput({
  label,
  value,
  invalid,
  onChange,
  inputRef,
}: {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <input
      ref={inputRef}
      aria-label={label}
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))}
      aria-invalid={invalid || undefined}
      placeholder="0"
      className={`min-h-12 w-20 rounded-[10px] border bg-paper px-3 text-center text-base tabular-nums focus-visible:outline-offset-0 ${
        invalid ? "border-danger" : "border-line-strong hover:border-pencil"
      }`}
    />
  );
}

function RequirementList({
  kind,
  title,
  hint,
  addLabel,
  items,
  error,
  onChange,
  inputRef,
}: {
  kind: RequirementKind;
  title: string;
  hint: string;
  addLabel: string;
  items: { id: string; label: string }[];
  error?: string;
  onChange: (items: { id: string; label: string }[]) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const [text, setText] = useState("");
  // What's wrong with the text in the box, before it joins the list.
  const [problem, setProblem] = useState<string>();
  const shownError = problem ?? error;

  function add() {
    const label = text.trim();
    if (!label) return;
    const found = items.some((i) => i.label.toLowerCase() === label.toLowerCase())
      ? "That’s already in the list."
      : (checkRequirement(label) ?? checkRoomFor(kind, items.length));
    setProblem(found);
    if (found) return;
    onChange([...items, { id: newId(label), label }]);
    setText("");
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <label htmlFor={`${id}-input`} className="text-[15px] font-bold">
          {title}
        </label>
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      </div>
      {items.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={title}>
          {items.map((item) => (
            <li
              key={item.id}
              className="inline-flex max-w-full items-center gap-1 rounded-lg border border-line-strong bg-paper py-1 pl-3 pr-1 text-[15px]"
            >
              <span className="min-w-0">{item.label}</span>
              <button
                type="button"
                onClick={() => {
                  onChange(items.filter((i) => i.id !== item.id));
                  setProblem(undefined);
                }}
                aria-label={`Remove ${item.label}`}
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-tint hover:text-danger"
              >
                <CloseIcon width={14} height={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id={`${id}-input`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={addLabel}
          aria-describedby={`${id}-hint${shownError ? ` ${id}-error` : ""}`}
          aria-invalid={shownError ? true : undefined}
          className={`min-h-11 min-w-0 flex-1 rounded-[10px] border bg-paper px-3.5 text-[15px] placeholder:text-pencil focus-visible:outline-offset-0 ${
            shownError ? "border-danger" : "border-line-strong hover:border-pencil"
          }`}
        />
        <Button variant="secondary" onClick={add} aria-label={addLabel}>
          <PlusIcon width={18} height={18} />
          <span className="hidden sm:inline">Add</span>
        </Button>
      </div>
      {shownError ? <FieldError id={`${id}-error`}>{shownError}</FieldError> : null}
    </div>
  );
}
