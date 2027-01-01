"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertIcon, CheckIcon, PencilIcon } from "@/components/icons";
import { CheckNote, NO_SCORE } from "@/components/match";
import { useReading } from "@/components/reading";
import { Badge } from "@/components/ui/bits";
import { Score, StatusBadge } from "@/components/ui/brand";
import { Button, linkClass } from "@/components/ui/button";
import { scoreProblemText } from "@/lib/ai/scores";
import { providerById } from "@/lib/ai-providers";
import { evidenceFor, experienceText, markWords, statusHelp, yearsRange, type InJob } from "@/lib/candidates";
import { experienceText as monthsText, jobText, periodText } from "@/lib/cv/experience";
import { interviewChecks, type CandidateStatus, type Job, type Requirement, type Result } from "@/lib/fake-data";
import { checkOf, privateTopic } from "@/lib/requirements";
import { useStore } from "@/lib/store";
import type { ProofState } from "./use-proof";

const decisions: { status: CandidateStatus; label: string }[] = [
  { status: "shortlisted", label: "Shortlist" },
  { status: "pending", label: "Pending" },
  { status: "saved", label: "Save" },
  { status: "rejected", label: "Reject" },
];

const FROM_SCAN = "Read from a scan, check this";

export function CandidateDetail({
  candidate: c,
  job,
  proof,
  error,
  onRetryProof,
  onDecide,
  nav,
  inFilteredList,
}: ProofState & {
  candidate: InJob;
  job: Job;
  onRetryProof: () => void;
  onDecide: (status: CandidateStatus) => void;
  nav: ReactNode;
  inFilteredList: boolean;
}) {
  const { invented } = useStore();
  const checked = job.requirements.flatMap((req, i) => (checkOf(req.label) === "cv" ? [{ req, result: c.results[i] ?? null }] : []));
  const must = checked.filter((x) => x.req.kind === "must");
  const nice = checked.filter((x) => x.req.kind === "nice");
  const ask = [...(invented ? interviewChecks : []), ...job.requirements.filter((r) => checkOf(r.label) === "interview").map((r) => r.label)];
  const notUsed = job.requirements.filter((r) => checkOf(r.label) === "private");

  /** The line from the CV that proves it, in parts. */
  function quoteFor(req: Requirement, result: Result | null): Quote {
    if (result !== "met" && result !== "partly") return null;
    if (invented) {
      const quote = evidenceFor(c, req, result);
      return quote && [{ text: quote.before, marked: false }, { text: quote.mark, marked: true }, { text: quote.after, marked: false }];
    }
    const line = proof?.lines[req.id];
    return line ? markWords(line, req.label) : null;
  }
  const group = { candidate: c, quoteFor, loading: !invented && !proof && !error };

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-paper md:rounded-none md:border-0">
      <header className="flex flex-col gap-3 p-4 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[24px] font-bold leading-tight">
              <bdi>{c.name}</bdi>
            </h2>
            {c.currentRole ? <p className="mt-1 text-ink-soft">{c.currentRole}</p> : null}
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
              {c.city ? <span>{c.city}</span> : null}
              <span className="break-all">{c.email ?? "No email address found"}</span>
              {c.personId ? (
                <Link href={`/cvs?person=${c.personId}`} className={linkClass}>
                  See their CV
                </Link>
              ) : null}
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
          {invented ? null : <span className="text-sm text-muted">Changing it is coming later.</span>}
          {c.savedEarlier ? <Badge tone="saved">Saved earlier</Badge> : null}
          {c.fromScan ? <Badge tone="warning">{FROM_SCAN}</Badge> : invented && c.scanned ? <Badge>Scanned CV, read with text recognition</Badge> : null}
          {c.cvCount > 1 ? <Badge tone="info">Sent {c.cvCount} CVs. {c.cvCount === 2 ? "Both are" : "All are"} stored</Badge> : null}
        </div>
        {!inFilteredList ? (
          <p className="text-sm text-muted">This candidate is hidden by the filters on the list.</p>
        ) : null}
        <div className="sm:hidden">{nav}</div>
      </header>

      {/* Decisions: under the name on a laptop, fixed at the bottom on a phone. */}
      {invented ? (
        <div className="fixed inset-x-0 bottom-[calc(61px+max(env(safe-area-inset-bottom),8px))] z-10 border-t border-line bg-paper/95 px-3 py-2.5 backdrop-blur md:sticky md:top-0 md:border-b md:bg-paper md:px-6 md:py-4 md:backdrop-blur-none">
          <DecisionBar status={c.status} name={c.name} onDecide={onDecide} />
        </div>
      ) : null}

      <div className={`flex flex-col gap-6 p-4 md:p-6 ${invented ? "" : "border-t border-line-soft"}`}>
        <section aria-label="AI score" className="grid gap-4 rounded-xl bg-mist p-4 sm:grid-cols-2">
          <ScoreFact candidate={c} job={job} />
          <ExperienceFact candidate={c} job={job} relevant={proof?.relevant} />
        </section>

        {error ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-xl bg-danger-tint p-4 text-[15px] sm:flex-row sm:items-center sm:justify-between">
            <p>{error}</p>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={onRetryProof}>
              Try again
            </Button>
          </div>
        ) : null}

        {must.length ? <RequirementGroup title="Must-haves" items={must} {...group} /> : null}
        {nice.length ? <RequirementGroup title="Nice-to-haves" items={nice} {...group} /> : null}

        {ask.length ? (
          <section aria-labelledby={`${c.id}-check`} className="flex flex-col gap-2">
            <h3 id={`${c.id}-check`} className="text-[17px] font-bold">
              Check in interview
            </h3>
            <ul className="flex flex-col gap-2">
              {ask.map((check) => (
                <li key={check} className="flex flex-col rounded-xl border border-dashed border-line-strong p-3">
                  <span className="font-bold">{check}</span>
                  <span className="text-sm text-muted">A CV can’t prove this. Ask about it in the interview. It doesn’t change the score.</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {notUsed.length ? (
          <section aria-labelledby={`${c.id}-private`} className="flex flex-col gap-2">
            <h3 id={`${c.id}-private`} className="text-[17px] font-bold">
              Not checked
            </h3>
            <ul className="flex flex-col gap-2">
              {notUsed.map((r) => (
                <li key={r.id} className="flex flex-col rounded-xl border border-dashed border-line-strong p-3">
                  <span className="font-bold">{r.label}</span>
                  <span className="text-sm text-muted">This is about {privateTopic(r.label)}. It’s never sent to the AI and doesn’t count.</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="flex flex-col gap-2 text-sm text-muted">
          {c.provider ? (
            <p className="flex items-start gap-1.5 text-pencil">
              <PencilIcon width={16} height={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              Checked by {providerById(c.provider).short}. HireSorted works out the score from these results, the same way for everyone.
            </p>
          ) : null}
          <p>
            Name, photo, age, gender, religion and marital status are not used for the score. The AI
            never changes a status: only you can.
          </p>
        </div>
      </div>

      {/* Room for the decision bar at the bottom of a phone screen. */}
      {invented ? <div className="h-20 md:hidden" aria-hidden="true" /> : null}
    </article>
  );
}

/** The score, or why there is none. */
function ScoreFact({ candidate: c, job }: { candidate: InJob; job: Job }) {
  const { score } = useReading();
  const [busy, setBusy] = useState(false);
  const { match } = c;
  const hasMissing = job.requirements.some((r, i) => r.kind === "must" && c.results[i] === "missing");
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="text-sm text-muted">AI score</span>
      {match ? <Score score={match.score} label={match.label} /> : <span className="font-bold">{NO_SCORE[c.state]}</span>}
      {match ? <CheckNote count={match.toCheck} /> : null}
      {match?.missingMustHave ? (
        <p className="flex items-start gap-1.5 text-sm text-ink-soft">
          <AlertIcon width={16} height={16} className="mt-0.5 shrink-0 text-pencil" />
          {hasMissing ? "A must-have is missing, so the label can’t go above Partial." : "A must-have still needs your check, so the label can’t go above Partial."}
        </p>
      ) : match ? (
        <p className="text-sm text-muted">A suggestion from the CV, not a decision.</p>
      ) : null}
      {c.olderCv ? <p className="text-sm text-ink-soft">This is from an older CV. Their newer one still has to be checked.</p> : null}
      {match ? null : <p className="text-sm text-ink-soft">{whyNoScore(c)}</p>}
      {c.state === "failed" && c.personId ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-1"
          busy={busy}
          busyLabel="Trying again…"
          onClick={() => {
            setBusy(true);
            void score(job.id, [c.personId!]).finally(() => setBusy(false));
          }}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}

function whyNoScore(c: InJob): string {
  switch (c.state) {
    case "unread":
      return "The AI hasn’t read their CV yet, so there’s nothing to check. Open their CV to see why.";
    case "waiting":
      return c.checkedBefore && !c.olderCv ? "Some requirements still have to be checked. The score shows when all of them are done." : "The score shows here as soon as the AI has checked every requirement.";
    case "paused":
      return c.checkedBefore && !c.olderCv ? "The requirements changed. The score shows when every requirement has been checked." : "They’re checked when you ask for it, above the list.";
    case "failed":
      return scoreProblemText[c.problem ?? "ours"];
    default:
      return "This job has no requirement that a CV can prove.";
  }
}

/** Relevant work, counted by us from the dates. It's apart from the score. */
function ExperienceFact({ candidate: c, job, relevant }: { candidate: InJob; job: Job; relevant?: NonNullable<ProofState["proof"]>["relevant"] }) {
  const { invented } = useStore();
  const asks = `The job asks for ${yearsRange(job.experience.min, job.experience.max)}.`;
  const isKnown = c.state === "done" || c.state === "nothing";
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">Experience</span>
      <p className="font-bold">{c.experience ?? (isKnown ? "Not clear" : "Not checked yet")}</p>
      <p className="text-sm text-ink-soft">
        {invented
          ? experienceText((c.months ?? 0) / 12, job)
          : c.months === null
            ? isKnown
              ? `The dates of their relevant jobs aren’t clear in the CV. ${asks}`
              : asks
            : `${c.months === 0 ? "No relevant work in the CV" : `${monthsText(c.months)} of relevant work`}. ${asks}`}
      </p>
      {c.experience === "Exact" && (c.months ?? 0) > job.experience.max * 12 ? <p className="text-sm text-muted">Only full years count.</p> : null}
      {c.experience !== null && relevant?.length ? (
        <ul aria-label="Jobs that were counted" className="flex flex-col gap-1 border-l-2 border-line pl-3 text-sm text-ink-soft">
          {relevant.map((one, i) => (
            <li key={i} className="wrap-anywhere">
              {jobText(one)} <span className="text-muted">({periodText(one) ?? "no dates, not counted"})</span>
            </li>
          ))}
        </ul>
      ) : null}
      {c.experience === "Above" ? (
        <p className="text-sm text-muted">More experience is information, not a reason to reject.</p>
      ) : null}
    </div>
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

const resultText: Record<Result, string> = { met: "Met", partly: "Partly met", missing: "Missing", check: "Check this" };

function ResultMark({ result }: { result: Result }) {
  if (result === "check") return <Badge tone="warning">{resultText.check}</Badge>;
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

type Quote = { text: string; marked: boolean }[] | null;

function RequirementGroup({
  title,
  items,
  candidate: c,
  quoteFor,
  loading,
}: {
  title: string;
  items: { req: Requirement; result: Result | null }[];
  candidate: InJob;
  quoteFor: (req: Requirement, result: Result | null) => Quote;
  /** The lines from the CV are on their way. */
  loading: boolean;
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
          const quote = quoteFor(req, result);
          return (
            <li key={req.id} className="flex flex-col gap-1.5 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-bold wrap-anywhere">{req.label}</span>
                {result ? <ResultMark result={result} /> : null}
              </div>
              {quote ? (
                <blockquote dir="auto" className="font-serif text-[16px] leading-relaxed text-ink wrap-anywhere">
                  “
                  {quote.map((part, i) => (part.marked ? <mark key={i}>{part.text}</mark> : part.text))}”
                </blockquote>
              ) : result === "missing" ? (
                <p className="text-sm text-muted">Not found in the CV.</p>
              ) : result === "check" ? (
                <p className="text-sm text-muted">
                  The AI says this is in the CV, but the line it gave isn’t there. It gets no points until someone has looked.{" "}
                  {c.personId ? (
                    <Link href={`/cvs?person=${c.personId}`} className={linkClass}>
                      Look in their CV
                    </Link>
                  ) : null}
                </p>
              ) : result === null ? (
                <p className="text-sm text-muted">Not checked yet.</p>
              ) : loading ? (
                <span className="h-5 w-3/4 animate-pulse rounded bg-line-soft" aria-label="Loading the line from the CV" />
              ) : null}
              {quote && c.fromScan ? <p className="text-sm text-[#7a4a05]">{FROM_SCAN}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
