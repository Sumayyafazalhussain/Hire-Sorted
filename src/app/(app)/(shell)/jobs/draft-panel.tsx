"use client";

import { useRef, useState } from "react";
import { AiKeyNotice } from "@/components/ai-key-notice";
import { CloseIcon, PencilIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError, TextField } from "@/components/ui/fields";
import { askAi } from "@/lib/inbox-api";
import { JOB_LIMITS } from "@/lib/job-rules";
import { useStore } from "@/lib/store";
import { YearsInput } from "./years-input";

export type Draft = { description: string; must: string[]; nice: string[] };

/** Development only, for invented data: a pretend draft from the title, years and key skills. */
function inventedDraft(title: string, city: string, min: string, max: string, skills: string[]): Draft {
  const years = min !== max ? `${min} to ${max} years` : `${max} years`;
  const place = city && city !== "Remote" ? `our team in ${city}` : "our team";
  const main = skills.slice(0, 2).join(" and ");
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    description:
      `We are hiring a ${title} to join ${place}. You will take ownership of day-to-day work in ${main}, ` +
      `work closely with the rest of the team and help us improve how we do things. ` +
      `We are looking for someone with ${years} of relevant experience who explains their work clearly and likes to learn.`,
    must: skills.slice(0, 3).map(capital),
    nice: [...skills.slice(3).map(capital), "Experience at a company of a similar size"].slice(0, 3),
  };
}

/**
 * "Draft with AI": HR gives the years and the key skills, and the AI writes a
 * description and requirements. Nothing changes in the form until HR uses the
 * draft, and nothing is saved until they press Save.
 */
export function DraftPanel({
  title,
  city,
  min,
  max,
  hasContent,
  onYears,
  onUse,
}: {
  title: string;
  city: string;
  min: string;
  max: string;
  /** The form already has a description or requirements, which the draft replaces. */
  hasContent: boolean;
  onYears: (field: "min" | "max", value: string) => void;
  onUse: (draft: Draft) => void;
}) {
  const { invented, settings } = useStore();
  const [open, setOpen] = useState(false);
  const [skills, setSkills] = useState("");
  const [skillsError, setSkillsError] = useState<string>();
  const [yearsError, setYearsError] = useState<string>();
  const [error, setError] = useState<string>();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [used, setUsed] = useState(false);
  const minRef = useRef<HTMLInputElement>(null);
  const skillsRef = useRef<HTMLInputElement>(null);
  // Two clicks in the same instant both come before `writing` is set. Each draft costs money.
  const sent = useRef(false);

  // The AI can only help once there is a title.
  if (!title) return null;
  if (!settings.ai) return <AiKeyNotice small>Draft with AI needs an AI key.</AiKeyNotice>;

  async function write() {
    if (sent.current) return;
    const list = skills.split(/[,\n]/).flatMap((s) => s.trim() || []);
    const years = !min || !max ? "Enter the fewest and the most years of experience." : Number(max) < Number(min) ? "The most years can’t be less than the fewest." : undefined;
    const noSkills = list.length ? undefined : "Add at least one key skill, such as React or bookkeeping.";
    setYearsError(years);
    setSkillsError(noSkills);
    setError(undefined);
    if (years) return minRef.current?.focus();
    if (noSkills) return skillsRef.current?.focus();
    sent.current = true;
    setWriting(true);
    const result = invented
      ? await new Promise<{ draft: Draft; error?: undefined }>((resolve) => setTimeout(() => resolve({ draft: inventedDraft(title, city, min, max, list) }), 1100))
      : await askAi<{ draft: Draft }>("draft", { title, minYears: Number(min), maxYears: Number(max), skills });
    sent.current = false;
    setWriting(false);
    if (result.draft) setDraft(result.draft);
    else setError(result.error ?? "The draft didn’t work. Try again.");
  }

  if (!open) {
    return (
      <>
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => {
            setOpen(true);
            setUsed(false);
            requestAnimationFrame(() => (min && max ? skillsRef : minRef).current?.focus());
          }}
        >
          <PencilIcon width={16} height={16} />
          Draft with AI
        </Button>
        {used ? (
          <p role="status" className="text-sm text-muted">
            The draft is in the form below. Check it and change anything you like. It isn’t saved yet.
          </p>
        ) : null}
      </>
    );
  }

  return (
    <section aria-label="Draft with AI" className="toast-in flex flex-col gap-4 rounded-xl border border-line bg-mist p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 font-bold">
          <PencilIcon width={18} height={18} className="text-pencil" />
          Draft with AI
        </p>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setDraft(null);
            setError(undefined);
          }}
          aria-label="Close Draft with AI"
          className="-m-2 flex size-9 items-center justify-center rounded-lg text-muted hover:bg-desk hover:text-ink"
        >
          <CloseIcon width={16} height={16} />
        </button>
      </div>
      <p className="text-[15px] text-muted">
        Tell the AI the years of experience and the key skills, so the draft fits this job. Nothing changes in the form
        until you choose to use the draft.
      </p>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[15px] font-bold">Years of experience</legend>
        <div className="flex items-center gap-3">
          <YearsInput
            inputRef={minRef}
            label="Fewest years for the draft"
            value={min}
            invalid={Boolean(yearsError)}
            onChange={(v) => {
              onYears("min", v);
              setYearsError(undefined);
            }}
          />
          <span className="text-muted">to</span>
          <YearsInput
            label="Most years for the draft"
            value={max}
            invalid={Boolean(yearsError)}
            onChange={(v) => {
              onYears("max", v);
              setYearsError(undefined);
            }}
          />
          <span className="text-muted">years</span>
        </div>
        {yearsError ? <FieldError>{yearsError}</FieldError> : null}
      </fieldset>
      <TextField
        ref={skillsRef}
        label="Key skills"
        placeholder="For example, Figma, branding, social media"
        hint="Separate skills with commas."
        maxLength={500}
        value={skills}
        onChange={(e) => {
          setSkills(e.target.value);
          setSkillsError(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void write();
          }
        }}
        error={skillsError}
      />
      <Button variant="secondary" className="self-start" onClick={() => void write()} busy={writing} busyLabel="Writing the draft…">
        {draft ? "Write it again" : "Write draft"}
      </Button>
      <div role="alert" className="empty:hidden">
        {error ? <FieldError>{error}</FieldError> : null}
      </div>

      {draft ? (
        <div className="toast-in flex flex-col gap-4 rounded-xl border border-line bg-paper p-4">
          <p className="text-sm text-pencil">AI draft. Check it before you use it.</p>
          <p className="whitespace-pre-line font-serif text-[17px] leading-relaxed">{draft.description}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <DraftList title="Must-haves" items={draft.must} />
            {draft.nice.length ? <DraftList title="Nice-to-haves" items={draft.nice} /> : null}
          </div>
          {hasContent ? <p className="text-sm text-ink-soft">Using it replaces the description and the requirements in the form below.</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                onUse({ ...draft, must: draft.must.slice(0, JOB_LIMITS.must), nice: draft.nice.slice(0, JOB_LIMITS.nice) });
                setDraft(null);
                setOpen(false);
                setUsed(true);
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
