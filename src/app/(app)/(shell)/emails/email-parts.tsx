"use client";

import { Fragment, type ReactNode, type RefObject } from "react";
import { placeholders } from "@/lib/emails";

/** An email as the candidate will see it, in the serif used for email text. */
export function EmailPreview({
  from,
  to,
  subject,
  body,
}: {
  from?: string;
  to?: string;
  subject: string;
  body: ReactNode;
}) {
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-paper">
      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-line-soft bg-mist px-4 py-3 text-sm">
        {from ? (
          <>
            <dt className="text-muted">From</dt>
            <dd className="break-all">{from}</dd>
          </>
        ) : null}
        {to ? (
          <>
            <dt className="text-muted">To</dt>
            <dd className="break-all">{to}</dd>
          </>
        ) : null}
        <dt className="text-muted">Subject</dt>
        <dd className="font-bold">{subject || <span className="font-normal text-muted">No subject yet</span>}</dd>
      </dl>
      <div className="whitespace-pre-wrap break-words px-4 py-4 font-serif text-[16.5px] leading-relaxed sm:px-5">
        {body || <span className="font-sans text-[15px] text-muted">No message yet</span>}
      </div>
    </article>
  );
}

const labelFor = new Map<string, string>(placeholders.map((p) => [p.key, p.label]));

/** Shows {first_name} as a small "First name" tag, so a template reads clearly. */
export function WithPlaceholders({ text }: { text: string }) {
  const parts = text.split(/(\{[a-z_]+\})/g);
  return (
    <>
      {parts.map((part, i) => {
        const key = part.match(/^\{([a-z_]+)\}$/)?.[1];
        const label = key ? labelFor.get(key) : undefined;
        return label ? (
          <span
            key={i}
            className="mx-px rounded bg-pen-tint px-1 py-px font-sans text-[0.8em] font-bold text-pen-dark"
          >
            {label}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </>
  );
}

/** Buttons that add a detail which changes for each candidate, where the cursor is. */
export function PlaceholderButtons({ onInsert }: { onInsert: (key: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-muted">Add a detail that changes for each candidate:</p>
      <div className="flex flex-wrap gap-1.5">
        {placeholders.map((p) => (
          <button
            key={p.key}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(p.key)}
            className="min-h-9 rounded-lg border border-line-strong bg-paper px-2.5 text-sm transition-colors hover:border-pen hover:bg-pen-tint hover:text-pen"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Puts text at the cursor in a field, then puts the cursor after it. */
export function insertAtCursor(
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  current: string,
  text: string,
  set: (value: string) => void,
) {
  const el = ref.current;
  const start = el?.selectionStart ?? current.length;
  const end = el?.selectionEnd ?? current.length;
  set(current.slice(0, start) + text + current.slice(end));
  requestAnimationFrame(() => {
    if (!el) return;
    el.focus();
    const at = start + text.length;
    el.setSelectionRange(at, at);
  });
}
