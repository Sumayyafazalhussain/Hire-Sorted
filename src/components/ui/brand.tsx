import { LogoMark } from "@/components/icons";
import { statusLabels } from "@/lib/candidates";
import type { CandidateStatus } from "@/lib/fake-data";
import type { ScoreLabel } from "@/lib/candidates";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-5 w-6 shrink-0" />
      <span className="text-[19px] font-bold">HireSorted</span>
    </span>
  );
}

const barCount: Record<ScoreLabel, number> = { Strong: 4, Good: 3, Partial: 2, Weak: 1 };

/**
 * The AI score in pencil grey: the number, four bars and the label.
 * Grey on purpose: a score is a suggestion, not a decision.
 */
export function Score({
  score,
  label,
  size = "md",
}: {
  score: number;
  label: ScoreLabel;
  size?: "sm" | "md";
}) {
  const filled = barCount[label];
  const heights = size === "sm" ? [6, 9, 12, 15] : [8, 12, 16, 20];
  return (
    <span className="inline-flex items-end gap-2">
      <span
        className={`font-bold leading-none tabular-nums ${size === "sm" ? "text-lg" : "text-[22px]"}`}
      >
        {score}
      </span>
      <span className="flex items-end gap-0.5 pb-0.5" aria-hidden="true">
        {heights.map((h, i) => (
          <span
            key={h}
            className={`w-[5px] rounded-[2px] ${i < filled ? "bg-pencil" : "bg-line"}`}
            style={{ height: h }}
          />
        ))}
      </span>
      <span className="text-sm text-muted">
        {label}
        <span className="sr-only"> match</span>
      </span>
    </span>
  );
}

const dotClass: Record<CandidateStatus, string> = {
  new: "border-[1.5px] border-status-new",
  shortlisted: "bg-status-shortlisted",
  pending: "bg-status-pending",
  hired: "bg-status-hired",
  rejected: "bg-status-rejected",
  saved: "bg-status-saved",
};

/** A candidate's status, chosen by HR: a small dot, with the word always shown. */
export function StatusBadge({ status }: { status: CandidateStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <StatusDot status={status} />
      {statusLabels[status]}
    </span>
  );
}

export function StatusDot({ status, className = "" }: { status: CandidateStatus; className?: string }) {
  return <span className={`size-2 shrink-0 rounded-full ${dotClass[status]} ${className}`} aria-hidden="true" />;
}
