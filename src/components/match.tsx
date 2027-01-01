import { AlertIcon } from "@/components/icons";
import { Score } from "@/components/ui/brand";
import type { ScoreState, Scored } from "@/lib/candidates";

/** Said where a score would be. */
export const NO_SCORE: Record<ScoreState, string> = {
  done: "No score",
  nothing: "No score",
  waiting: "Waiting to be scored",
  paused: "Not scored yet",
  failed: "Couldn’t be scored",
  unread: "CV not read yet",
};

/** The score, or why there is none. */
export function MatchText({ scored }: { scored: Pick<Scored, "match" | "state"> }) {
  return scored.match ? (
    <Score score={scored.match.score} label={scored.match.label} size="sm" />
  ) : (
    <span className={`text-sm ${scored.state === "failed" ? "text-danger" : "text-muted"}`}>{NO_SCORE[scored.state]}</span>
  );
}

/** Beside a score when proof isn't in the CV, so a good person isn't missed. */
export function CheckNote({ count, short = false }: { count: number; short?: boolean }) {
  if (count === 0) return null;
  return (
    <span className="flex items-start gap-1.5 text-sm text-[#7a4a05]">
      <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      {short ? `${count} to check` : `${count} ${count === 1 ? "requirement needs" : "requirements need"} your check. The score may be too low.`}
    </span>
  );
}
