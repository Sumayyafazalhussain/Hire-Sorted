"use client";

import { useId, useRef, useState, type FormEvent, type Ref } from "react";
import { AiKeyNotice, useAiReady } from "@/components/ai-key-notice";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, TextArea, TextField } from "@/components/ui/fields";
import { genericEvidence, yearsRange } from "@/lib/candidates";
import type { Job, Requirement, RequirementKind } from "@/lib/fake-data";

/** The years the draft was written for go into the form with it. */
type Draft = { description: string; must: string[]; nice: string[]; min: string; max: string };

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

type Field = "title" | "code" | "city" | "years" | "description" | "must";
type Errors = Partial<Record<Field, string>>;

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

/** A short code from the title, such as GD-06 for Graphic Designer. */
export function suggestCode(title: string, number: number) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length >= 2
      ? words.slice(0, 3).map((w) => w[0]).join("")
      : (words[0] ?? "JOB").slice(0, 3);
  return `${letters.toUpperCase().replace(/[^A-Z]/g, "") || "JOB"}-${String(number).padStart(2, "0")}`;
}

function newId(label: string) {
  return `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Pretend AI: writes a draft from the title, years and key skills. */
function writeDraft(title: string, city: string, min: string, max: string, skills: string[]): Draft {
  const years = yearsRange(Number(min || max || "2"), Number(max || min || "2"));
  const place = city && city !== "Remote" ? `our team in ${city}` : "our team";
  const main = skills.slice(0, 2).join(" and ") || "this field";
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    description:
      `We are hiring a ${title} to join ${place}. You will take ownership of day-to-day work in ${main}, ` +
      `work closely with the rest of the team and help us improve how we do things. ` +
      `We are looking for someone with ${years} of relevant experience who explains their work clearly and likes to learn.`,
    must: skills.slice(0, 3).map(capital),
    nice: [...skills.slice(3).map(capital), "Clear written English", "Experience at a company of a similar size"].slice(0, 3),
    min,
    max,
  };
}

export function JobDialog({
  open,
  job,
  nextNumber,
  codesInUse,
  onClose,
  onSave,
}: {
  open: boolean;
  /** The job to edit, or null to add one. */
  job: Job | null;
  nextNumber: number;
  codesInUse: string[];
  onClose: () => void;
  onSave: (job: Job) => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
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
          nextNumber={nextNumber}
          codesInUse={codesInUse}
          onCancel={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}

function JobForm({
  job,
  nextNumber,
  codesInUse,
  onCancel,
  onSave,
}: {
  job: Job | null;
  nextNumber: number;
  codesInUse: string[];
  onCancel: () => void;
  onSave: (job: Job) => void;
}) {
  const formId = useId();
  const [form, setForm] = useState<Form>(() => toForm(job));
  const [codeTouched, setCodeTouched] = useState(Boolean(job));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  // The AI draft panel.
  const aiReady = useAiReady();
  const [aiOpen, setAiOpen] = useState(false);
  const [skills, setSkills] = useState("");
  const [aiError, setAiError] = useState<string>();
  const [aiYearsError, setAiYearsError] = useState<string>();
  // The panel has its own years, so the form changes only when the draft is used.
  const [aiYears, setAiYears] = useState({ min: "", max: "" });
  const aiMinRef = useRef<HTMLInputElement>(null);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftUsed, setDraftUsed] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const minRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const mustRef = useRef<HTMLInputElement>(null);
  const skillsRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof Form>(field: K, value: Form[K]) {
    setForm((f) => {
      const next = { ...f, [field]: value };
      // Suggest a code from the title until HR types their own.
      if (field === "title" && !codeTouched) next.code = value ? suggestCode(value as string, nextNumber) : "";
      return next;
    });
    const key = field === "min" || field === "max" ? "years" : field === "nice" ? undefined : (field as Field);
    if (key && errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function generate() {
    const list = skills
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const yearsError =
      aiYears.min.trim() === "" || aiYears.max.trim() === ""
        ? "Enter the fewest and the most years of experience."
        : Number(aiYears.max) < Number(aiYears.min)
          ? "The most years can’t be less than the fewest."
          : undefined;
    const skillsError = list.length ? undefined : "Add at least one key skill, such as React or bookkeeping.";
    setAiYearsError(yearsError);
    setAiError(skillsError);
    if (yearsError) return aiMinRef.current?.focus();
    if (skillsError) return skillsRef.current?.focus();
    setWriting(true);
    setDraft(null);
    setTimeout(() => {
      setWriting(false);
      setDraft(writeDraft(form.title.trim(), form.city.trim(), aiYears.min, aiYears.max, list));
    }, 1100);
  }

  function acceptDraft() {
    if (!draft) return;
    setForm((f) => ({
      ...f,
      min: draft.min,
      max: draft.max,
      description: draft.description,
      must: draft.must.map((label) => ({ id: newId(label), label })),
      nice: draft.nice.map((label) => ({ id: newId(label), label })),
    }));
    setErrors((e) => ({ ...e, years: undefined, description: undefined, must: undefined }));
    setDraft(null);
    setAiOpen(false);
    setDraftUsed(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = form.code.trim().toUpperCase();
    const min = Number(form.min);
    const max = Number(form.max);
    const yearsMissing = form.min.trim() === "" || form.max.trim() === "";
    const next: Errors = {
      title: form.title.trim() ? undefined : "Enter a job title.",
      code: !code
        ? "Enter a short code for applicants to put in the subject line."
        : codesInUse.includes(code) && code !== job?.code
          ? "Another job already uses this code. Choose a different one."
          : undefined,
      city: form.city.trim() ? undefined : "Enter the city, or Remote.",
      years: yearsMissing
        ? "Enter the fewest and the most years of experience."
        : !Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < 0
          ? "Enter the years as whole numbers, such as 2 and 4."
          : max < min
            ? "The most years can’t be less than the fewest."
            : undefined,
      description: form.description.trim() ? undefined : aiReady ? "Write a short description, or use Draft with AI." : "Write a short description.",
      must: form.must.length ? undefined : "Add at least one must-have, so candidates can be ranked.",
    };
    setErrors(next);
    const firstError = (["title", "code", "city", "years", "description", "must"] as Field[]).find((f) => next[f]);
    if (firstError) {
      const refs = { title: titleRef, code: codeRef, city: cityRef, years: minRef, description: descriptionRef, must: mustRef };
      return refs[firstError].current?.focus();
    }

    const oldRequirements = new Map(job?.requirements.map((r) => [r.id, r]));
    const requirement = (item: { id: string; label: string }, kind: RequirementKind): Requirement => {
      const old = oldRequirements.get(item.id);
      return old ? { ...old, kind } : { id: item.id, label: item.label, kind, ...genericEvidence(item.label) };
    };

    setSaving(true);
    setTimeout(() => {
      onSave({
        id: job?.id ?? `job-${Date.now().toString(36)}`,
        code,
        title: form.title.trim(),
        city: form.city.trim(),
        status: job?.status ?? "open",
        createdDaysAgo: job?.createdDaysAgo ?? 0,
        experience: { min, max },
        description: form.description.trim(),
        requirements: [
          ...form.must.map((item) => requirement(item, "must")),
          ...form.nice.map((item) => requirement(item, "nice")),
        ],
      });
    }, 400);
  }

  const hasTitle = form.title.trim().length > 0;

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

        {/* The AI can only help once there is a title, and with a key. */}
        {hasTitle && !aiReady ? (
          <AiKeyNotice small>To draft the job with AI, add a key first.</AiKeyNotice>
        ) : null}
        {hasTitle && aiReady && !aiOpen ? (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => {
            setAiYears({ min: form.min, max: form.max });
            setAiOpen(true);
            requestAnimationFrame(() => (form.min ? skillsRef : aiMinRef).current?.focus());
          }}>
            <PencilIcon width={16} height={16} />
            Draft with AI
          </Button>
        ) : null}

        {hasTitle && aiReady && aiOpen ? (
          <section
            aria-label="Draft with AI"
            className="toast-in flex flex-col gap-4 rounded-xl border border-line bg-mist p-4"
          >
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
            <p className="text-[15px] text-muted">
              Tell the AI the years of experience and the key skills, so the draft fits this job.
              Nothing changes in the form until you choose to use the draft.
            </p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-[15px] font-bold">Years of experience</legend>
              <div className="flex items-center gap-3">
                <YearsInput
                  inputRef={aiMinRef}
                  label="Fewest years"
                  value={aiYears.min}
                  invalid={Boolean(aiYearsError)}
                  onChange={(v) => {
                    setAiYears((y) => ({ ...y, min: v }));
                    setAiYearsError(undefined);
                  }}
                />
                <span className="text-muted">to</span>
                <YearsInput
                  label="Most years"
                  value={aiYears.max}
                  invalid={Boolean(aiYearsError)}
                  onChange={(v) => {
                    setAiYears((y) => ({ ...y, max: v }));
                    setAiYearsError(undefined);
                  }}
                />
                <span className="text-muted">years</span>
              </div>
              {aiYearsError ? <FieldError>{aiYearsError}</FieldError> : null}
            </fieldset>
            <TextField
              ref={skillsRef}
              label="Key skills"
              placeholder="For example, Figma, branding, social media"
              hint="Separate skills with commas. The first three become must-haves."
              value={skills}
              onChange={(e) => {
                setSkills(e.target.value);
                if (aiError) setAiError(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  generate();
                }
              }}
              error={aiError}
            />
            <Button variant="secondary" className="self-start" onClick={generate} busy={writing} busyLabel="Writing the draft…">
              {draft ? "Write it again" : "Write draft"}
            </Button>

            {draft ? (
              <div className="toast-in flex flex-col gap-4 rounded-xl border border-line bg-paper p-4">
                <p className="text-sm text-pencil">AI draft. Check it before you use it.</p>
                <p className="font-serif text-[17px] leading-relaxed">{draft.description}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <DraftList title="Must-haves" items={draft.must} />
                  <DraftList title="Nice-to-haves" items={draft.nice} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={acceptDraft}>Use this draft</Button>
                  <Button variant="quiet" onClick={() => setDraft(null)}>
                    Discard
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
        {draftUsed ? (
          <p role="status" className="text-sm text-muted">
            The draft is in the form below. Change anything you like before you save.
          </p>
        ) : null}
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
        <TextField
          ref={codeRef}
          label="Job code"
          value={form.code}
          onChange={(e) => {
            setCodeTouched(true);
            update("code", e.target.value.toUpperCase());
          }}
          hint="Ask applicants to put it in the email subject. It makes matching more reliable."
          error={errors.code}
          className="uppercase"
        />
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
        title="Must-haves"
        hint="A candidate missing one can’t be labelled higher than Partial."
        addLabel="Add a must-have"
        inputRef={mustRef}
        items={form.must}
        error={errors.must}
        onChange={(items) => update("must", items)}
      />
      <RequirementList
        title="Nice-to-haves"
        hint="These raise the score but are not required."
        addLabel="Add a nice-to-have"
        items={form.nice}
        onChange={(items) => update("nice", items)}
      />

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" busy={saving} busyLabel="Saving…">
          {job ? "Save changes" : "Add job"}
        </Button>
      </div>
    </form>
  );
}

function DraftList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-sm font-bold">{title}</p>
      <ul className="mt-1 list-disc pl-5 font-serif text-base leading-relaxed">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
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
  title,
  hint,
  addLabel,
  items,
  error,
  onChange,
  inputRef,
}: {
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
  const [duplicate, setDuplicate] = useState(false);

  function add() {
    const label = text.trim();
    if (!label) return;
    if (items.some((i) => i.label.toLowerCase() === label.toLowerCase())) {
      setDuplicate(true);
      return;
    }
    onChange([...items, { id: newId(label), label }]);
    setText("");
    setDuplicate(false);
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
              className="inline-flex items-center gap-1 rounded-lg border border-line-strong bg-paper py-1 pl-3 pr-1 text-[15px]"
            >
              {item.label}
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i.id !== item.id))}
                aria-label={`Remove ${item.label}`}
                className="flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-tint hover:text-danger"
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
            setDuplicate(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={addLabel}
          aria-describedby={`${id}-hint${error || duplicate ? ` ${id}-error` : ""}`}
          aria-invalid={error ? true : undefined}
          className={`min-h-11 min-w-0 flex-1 rounded-[10px] border bg-paper px-3.5 text-[15px] placeholder:text-pencil focus-visible:outline-offset-0 ${
            error ? "border-danger" : "border-line-strong hover:border-pencil"
          }`}
        />
        <Button variant="secondary" onClick={add} aria-label={addLabel}>
          <PlusIcon width={18} height={18} />
          <span className="hidden sm:inline">Add</span>
        </Button>
      </div>
      {duplicate ? <FieldError id={`${id}-error`}>That’s already in the list.</FieldError> : null}
      {error && !duplicate ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}
