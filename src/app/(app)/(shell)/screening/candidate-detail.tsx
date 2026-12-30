"use client";

import type { ReactNode } from "react";
import { AlertIcon, CheckIcon } from "@/components/icons";
import { Badge } from "@/components/ui/bits";
import { Score, StatusBadge } from "@/components/ui/brand";
import {
  evidenceFor,
  experienceText,
  statusHelp,
  type Assessed,
} from "@/lib/candidates";
import { interviewChecks, type CandidateStatus, type Job, type Requirement, type Result } from "@/lib/fake-data";

const decisions: { status: CandidateStatus; label: string }[] = [
  { status: "shortlisted", label: "Shortlist" },
  { status: "pending", label: "Pending" },
  { status: "saved", label: "Save" },
  { status: "rejected", label: "Reject" },
];

export function CandidateDetail({
  candidate: c,
  job,
  onDecide,
  nav,
  inFilteredList,
}: {
  candidate: Assessed;
  job: Job;
  onDecide: (status: CandidateStatus) => void;
  nav: ReactNode;
  inFilteredList: boolean;
}) {
  const must = job.requirements.map((req, i) => ({ req, result: c.results[i] ?? "missing" })).filter((x) => x.req.kind === "must");
  const nice = job.requirements.map((req, i) => ({ req, result: c.results[i] ?? "missing" })).filter((x) => x.req.kind === "nice");

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-paper md:rounded-none md:border-0">
      <header className="flex flex-col gap-3 p-4 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[24px] font-bold leading-tight">{c.name}</h2>
            <p className="mt-1 text-ink-soft">{c.currentRole}</p>
            <p className="mt-0.5 text-sm text-muted">
              {c.city}
              <span className="ml-3 break-all">{c.email}</span>
            </p>
          </div>
          <div className="hidden shrink-0 sm:block">{nav}</div>
        </div>

        {/* The current status, always visible, on a phone as well. */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-mist px-2.5 py-1">
            <span className="text-sm text-muted">Status</span>
            <StatusBadge status={c.status} />
          </span>
          {c.savedEarlier ? <Badge tone="saved">Saved earlier</Badge> : null}
          {c.scanned ? <Badge>Scanned CV, read with text recognition</Badge> : null}
          {c.cvCount > 1 ? <Badge tone="info">Sent {c.cvCount} CVs. {c.cvCount === 2 ? "Both are" : "All are"} stored</Badge> : null}
        </div>
        {!inFilteredList ? (
          <p className="text-sm text-muted">This candidate is hidden by the filters on the list.</p>
        ) : null}
        <div className="sm:hidden">{nav}</div>
      </header>

      {/* Decisions: under the name on a laptop, fixed at the bottom on a phone. */}
      <div className="fixed inset-x-0 bottom-[calc(61px+max(env(safe-area-inset-bottom),8px))] z-10 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur md:sticky md:top-0 md:border-b md:bg-paper md:px-6 md:py-4 md:backdrop-blur-none">
        <DecisionBar status={c.status} name={c.name} onDecide={onDecide} />
      </div>

      <div className="flex flex-col gap-6 p-4 md:p-6">
        <section aria-label="AI score" className="grid gap-4 rounded-xl bg-mist p-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">AI score</span>
            <Score score={c.score} label={c.label} />
            {c.missingMustHave ? (
              <p className="flex items-start gap-1.5 text-sm text-ink-soft">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0 text-pencil" />
                A must-have is missing, so the label can’t go above Partial.
              </p>
            ) : (
              <p className="text-sm text-muted">A suggestion from the CV, not a decision.</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">Experience</span>
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{c.experience}</span>
            </p>
            <p className="text-sm text-ink-soft">{experienceText(c.years, job)}</p>
            {c.experience === "Above" ? (
              <p className="text-sm text-muted">More experience is information, not a reason to reject.</p>
            ) : null}
          </div>
        </section>

        <RequirementGroup title="Must-haves" items={must} candidateId={c.id} />
        {nice.length ? <RequirementGroup title="Nice-to-haves" items={nice} candidateId={c.id} /> : null}

        <section aria-labelledby={`${c.id}-check`} className="flex flex-col gap-2">
          <h3 id={`${c.id}-check`} className="text-[17px] font-bold">
            Check in interview
          </h3>
          <ul className="flex flex-col gap-2">
            {interviewChecks.map((check) => (
              <li key={check} className="flex flex-col rounded-xl border border-dashed border-line-strong p-3">
                <span className="font-bold">{check}</span>
                <span className="text-sm text-muted">A CV can’t prove this. Ask about it in the interview.</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-sm text-muted">
          Name, photo, age, gender, religion and marital status are not used for the score. The AI
          never changes a status: only you can.
        </p>
      </div>

      {/* Room for the decision bar at the bottom of a phone screen. */}
      <div className="h-20 md:hidden" aria-hidden="true" />
    </article>
  );
}

function DecisionBar({
  status,
  name,
  onDecide,
}: {
  status: CandidateStatus;
  name: string;
  onDecide: (status: CandidateStatus) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={`Decision for ${name}`} className="grid grid-cols-4 gap-1.5 md:flex md:flex-wrap md:gap-2">
        {decisions.map((d) => {
          const chosen = status === d.status;
          return (
            <button
              key={d.status}
              type="button"
              aria-pressed={chosen}
              onClick={() => onDecide(d.status)}
              title={statusHelp[d.status]}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border px-2 text-[15px] font-bold transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px md:px-4 ${
                chosen
                  ? "border-pen bg-pen text-white"
                  : d.status === "rejected"
                    ? "border-line-strong bg-paper text-ink hover:border-danger hover:bg-danger-tint hover:text-danger"
                    : "border-line-strong bg-paper text-ink hover:border-pen hover:bg-pen-tint hover:text-pen"
              }`}
            >
              {chosen ? <CheckIcon width={16} height={16} className="hidden sm:block" /> : null}
              {d.label}
            </button>
          );
        })}
      </div>
      <p className="hidden text-sm text-muted md:block">
        {status === "new" ? "Not reviewed yet. Choose what happens next." : `Now: ${statusHelp[status].toLowerCase()}.`}
      </p>
    </div>
  );
}

const resultText: Record<Result, string> = { met: "Met", partly: "Partly met", missing: "Missing" };

function ResultMark({ result }: { result: Result }) {
  // Shapes, not colours: the AI's findings stay in pencil grey.
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-soft">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        {result === "met" ? (
          <circle cx="7" cy="7" r="6" fill="var(--color-pencil)" />
        ) : result === "partly" ? (
          <>
            <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--color-pencil)" strokeWidth="1.5" />
            <path d="M7 1.5a5.5 5.5 0 0 1 0 11z" fill="var(--color-pencil)" />
          </>
        ) : (
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--color-line-strong)" strokeWidth="1.5" strokeDasharray="2.5 2" />
        )}
      </svg>
      {resultText[result]}
    </span>
  );
}

function RequirementGroup({
  title,
  items,
  candidateId,
}: {
  title: string;
  items: { req: Requirement; result: Result }[];
  candidateId: string;
}) {
  const metCount = items.filter((i) => i.result === "met").length;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-baseline justify-between gap-3 text-[17px] font-bold">
        {title}
        <span className="text-sm font-normal text-muted">
          {metCount} of {items.length} met
        </span>
      </h3>
      <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
        {items.map(({ req, result }) => {
          const quote = evidenceFor({ id: candidateId }, req, result);
          return (
            <li key={req.id} className="flex flex-col gap-1.5 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-bold">{req.label}</span>
                <ResultMark result={result} />
              </div>
              {quote ? (
                <blockquote className="font-serif text-[16px] leading-relaxed text-ink">
                  “{quote.before}
                  <mark>{quote.mark}</mark>
                  {quote.after}”
                </blockquote>
              ) : (
                <p className="text-sm text-muted">Not found in the CV.</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
