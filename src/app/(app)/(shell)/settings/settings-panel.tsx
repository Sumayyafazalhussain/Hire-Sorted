import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** One group of settings, such as "Password", on a white card. */
export function SettingsPanel({
  title,
  description,
  children,
  tone = "normal",
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** "danger" marks actions that delete things. */
  tone?: "normal" | "danger";
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col gap-4 rounded-2xl border bg-paper p-4 sm:p-5 md:p-6 ${
        tone === "danger" ? "border-danger/35" : "border-line"
      }`}
    >
      <div className="flex flex-col gap-1">
        <h3 id={id} className={`text-[17px] font-bold ${tone === "danger" ? "text-danger" : ""}`}>
          {title}
        </h3>
        {description ? <div className="text-[15px] text-muted">{description}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** A label and its value, such as "Email" and the address, with an action beside it. */
export function SettingRow({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <div className="break-words text-[16px]">{value}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Save and Discard, at the bottom of a form. Shown only when something changed. */
export function SaveBar({
  dirty,
  busy,
  saveLabel = "Save changes",
  onDiscard,
}: {
  dirty: boolean;
  busy?: boolean;
  saveLabel?: string;
  onDiscard: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
      <p role="status" className="text-sm text-muted">
        {dirty ? "You have changes that aren’t saved." : "All changes saved."}
      </p>
      <div className="ml-auto flex gap-2">
        {dirty ? (
          <button
            type="button"
            onClick={onDiscard}
            className="min-h-11 rounded-[10px] px-4 text-[15px] font-bold text-ink-soft transition-colors hover:bg-desk hover:text-ink"
          >
            Discard
          </button>
        ) : null}
        <Button type="submit" disabled={!dirty} busy={busy} busyLabel="Saving…">
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
