"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckIcon, CopyIcon } from "@/components/icons";
import { phoneBleed } from "@/lib/page-width";

type Tone = "neutral" | "info" | "warning" | "danger" | "saved" | "highlight";

const tones: Record<Tone, string> = {
  neutral: "bg-mist text-ink-soft border border-line",
  info: "bg-pen-tint text-pen-dark",
  warning: "bg-[#fdf3e2] text-[#7a4a05]",
  danger: "bg-danger-tint text-danger",
  saved: "bg-[#f1ecf9] text-[#5b3a8c]",
  highlight: "bg-highlighter text-ink",
};

/** A small label such as "Saved earlier" or "Could not read". */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/**
 * A row of buttons where one is chosen, such as the candidate status tabs.
 * Each option can show a count.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  scroll = false,
}: {
  label: string;
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  scroll?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex gap-1 rounded-xl border border-line bg-paper p-1 ${
        scroll
          ? `${phoneBleed} overflow-x-auto rounded-none border-x-0 sm:mx-0 sm:rounded-xl sm:border-x sm:px-1`
          : "w-fit"
      }`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[15px] transition-colors ${
              selected ? "bg-ink font-bold text-white" : "text-ink hover:bg-desk"
            }`}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className={`min-w-6 rounded-full px-1.5 text-center text-[13px] tabular-nums ${
                  selected ? "bg-white/20 text-white" : "bg-desk text-ink-soft"
                }`}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** A button that copies text and says "Copied" for a moment. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          // The browser refused. Nothing else to do.
        }
      }}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      className="inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-desk hover:text-ink"
    >
      {copied ? <CheckIcon width={16} height={16} className="text-status-hired" /> : <CopyIcon width={16} height={16} />}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}

/** A thin progress bar with a label, for imports. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-[15px]">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{Math.round(value)}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-2 overflow-hidden rounded-full bg-desk"
      >
        <div
          className="h-full rounded-full bg-pen transition-[width] duration-300"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

/** A friendly box for "nothing here" moments, with what to do next. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line-strong bg-paper p-5 md:p-6">
      <div className="max-w-full">
        <p className="font-bold">{title}</p>
        {children ? <div className="mt-1 text-[15px] text-muted">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
