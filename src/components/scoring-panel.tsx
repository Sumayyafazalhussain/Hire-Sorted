"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AiKeyNotice } from "@/components/ai-key-notice";
import { AlertIcon } from "@/components/icons";
import { useReading } from "@/components/reading";
import { ProgressBar } from "@/components/ui/bits";
import { Button, linkClass } from "@/components/ui/button";
import { costText, scoreHoldText, scoringCost } from "@/lib/ai/scores";
import type { InJob } from "@/lib/candidates";
import type { Job } from "@/lib/fake-data";
import { checkOf } from "@/lib/requirements";
import { useStore } from "@/lib/store";

/** One request can name this many people. More than that means everyone in the job. */
const MOST_NAMES = 1000;
const peopleText = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/**
 * How far scoring one job is, why it waits, and who waits for HR: people in a
 * closed job, people to check again after a change, and people who stopped
 * after three tries. Nothing is paid for before HR presses the button.
 */
export function ScoringPanel({ job, people }: { job: Job; people: InJob[] }) {
  const { settings, isAdmin } = useStore();
  const { progress, scoring, scoreHold, offline, tryNow, score } = useReading();
  const { ai } = settings;
  const unscored = people.filter((p) => !p.match);
  if (!ai) {
    if (unscored.length === 0) return null;
    return <AiKeyNotice>{unscored.length === people.length ? "No AI key is added, so nobody is scored yet." : "No AI key is added, so new people aren’t scored."}</AiKeyNotice>;
  }

  const mine = scoring.find((one) => one.job === job.id);
  const done = mine ? mine.scored + mine.failed : 0;
  const total = mine ? done + mine.left : 0;
  const needsSettings = scoreHold?.reason === "key" || scoreHold?.reason === "access";

  const toScore = job.requirements.filter((r) => checkOf(r.label) === "cv");
  const paused = people.filter((p) => p.state === "paused");
  const again = paused.filter((p) => p.checkedBefore && !p.olderCv);
  const first = paused.filter((p) => !p.checkedBefore || p.olderCv);
  const failed = people.filter((p) => p.state === "failed");
  // What each person still has to be checked for.
  const open = (p: InJob) => (p.checkedBefore && !p.olderCv ? job.requirements.filter((r, i) => checkOf(r.label) === "cv" && p.results[i] === null) : toScore);
  const cost = (list: InJob[]) => costText(list.reduce((sum, p) => sum + scoringCost(ai.provider, 1, open(p).length), 0));
  const added = job.requirements.filter((r) => again.some((p) => open(p).includes(r)));

  return (
    <>
      {mine ? (
        <section aria-label="Scoring" className="toast-in flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 md:p-5">
          <ProgressBar
            value={(done / total) * 100}
            label={scoreHold || offline ? `${done} of ${peopleText(total)} scored` : `Scoring ${done} of ${peopleText(total)} with AI…`}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div role="status" className="min-w-0 text-[15px] text-muted">
              {offline ? (
                <p className="text-danger">{offline}</p>
              ) : scoreHold ? (
                <p className="text-ink">
                  {scoreHoldText(scoreHold.reason, ai.provider, isAdmin)}
                  {scoreHold.when ? ` It continues ${scoreHold.when}.` : ""}{" "}
                  {needsSettings && isAdmin ? (
                    <Link href="/settings?section=ai" className={linkClass}>
                      Open Settings
                    </Link>
                  ) : null}
                </p>
              ) : progress ? (
                <p>New CVs are read first. Scoring goes on after that.</p>
              ) : (
                <p>You can keep working. If you close HireSorted, the rest waits, and goes on when someone from your company opens it again.</p>
              )}
            </div>
            {scoreHold ? (
              <Button variant="secondary" size="sm" className="shrink-0 self-start" onClick={tryNow}>
                Try again now
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {first.length ? (
        <Ask label={`Score ${peopleText(first.length)}`} title="People who wait to be scored" onStart={() => score(job.id, named(first))}>
          {job.status === "closed" ? "This job is closed, so nobody is scored by itself. " : ""}
          {peopleText(first.length)} {first.length === 1 ? "waits" : "wait"} until you ask. Scoring them costs {cost(first)} on a paid plan.
        </Ask>
      ) : null}
      {again.length ? (
        <Ask label={`Check ${peopleText(again.length)} again`} title="People to check again" onStart={() => score(job.id, named(again))}>
          {added.length ? (
            <>
              This job changed after {peopleText(again.length)} {again.length === 1 ? "was" : "were"} scored. They still have to be checked for{" "}
              {added.map((r, i) => (
                <span key={r.id}>
                  {i === 0 ? "" : i === added.length - 1 ? " and " : ", "}“{r.label}”
                </span>
              ))}
              , so they have no score until then.
            </>
          ) : (
            <>The job title changed, so HireSorted has to find out again which of their jobs are relevant. Their scores stay.</>
          )}{" "}
          It costs {cost(again)} on a paid plan.
        </Ask>
      ) : null}
      {failed.length ? (
        <Ask label="Try again" title="People who couldn’t be scored" danger onStart={() => score(job.id, named(failed))}>
          {peopleText(failed.length)} couldn’t be scored. Open {failed.length === 1 ? "them" : "each one"} to see why.
        </Ask>
      ) : null}
    </>
  );
}

const named = (people: InJob[]) => (people.length > MOST_NAMES ? undefined : people.flatMap((p) => p.personId ?? []));

function Ask({ title, label, danger = false, onStart, children }: { title: string; label: string; danger?: boolean; onStart: () => Promise<number | null>; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 md:p-5">
      <p className="flex gap-3 text-[15px]">
        <AlertIcon className={`mt-0.5 shrink-0 ${danger ? "text-danger" : "text-muted"}`} aria-hidden="true" />
        <span>{children}</span>
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0 self-start"
        busy={busy}
        onClick={() => {
          setBusy(true);
          void onStart().finally(() => setBusy(false));
        }}
      >
        {label}
      </Button>
    </section>
  );
}
