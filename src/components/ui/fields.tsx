"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { AlertIcon, EyeIcon, EyeOffIcon } from "@/components/icons";

type FieldProps = {
  label: string;
  /** Shown under the field, for example the password rules. */
  hint?: ReactNode;
  error?: string;
  /** Shown on the right of the label, for example "Forgot password?". */
  labelAside?: ReactNode;
};

const inputBase =
  "w-full min-h-12 rounded-[10px] border bg-paper px-3.5 text-base text-ink placeholder:text-pencil " +
  "focus-visible:outline-offset-0";

function inputClass(error?: string) {
  return `${inputBase} ${error ? "border-danger" : "border-line-strong hover:border-pencil"}`;
}

// Pages stay in the page after you leave them, so ids must be unique:
// useId gives every field its own.
function useFieldIds(hint?: ReactNode, error?: string) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");
  return { id, hintId, errorId, describedBy: describedBy || undefined };
}

function FieldFrame({
  id,
  label,
  labelAside,
  hint,
  hintId,
  error,
  errorId,
  children,
}: FieldProps & { id: string; hintId: string; errorId: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-bold">
          {label}
        </label>
        {labelAside}
      </div>
      {children}
      {hint ? (
        <div id={hintId} className="text-sm text-muted">
          {hint}
        </div>
      ) : null}
      {error ? (
        <p id={errorId} className="flex items-start gap-1.5 text-sm text-danger">
          <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  labelAside,
  className = "",
  ...input
}: FieldProps & ComponentProps<"input">) {
  const ids = useFieldIds(hint, error);
  return (
    <FieldFrame label={label} hint={hint} error={error} labelAside={labelAside} {...ids}>
      <input
        id={ids.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={`${inputClass(error)} ${className}`}
        {...input}
      />
    </FieldFrame>
  );
}

export function PasswordField({
  label,
  hint,
  error,
  labelAside,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "type">) {
  const ids = useFieldIds(hint, error);
  const [visible, setVisible] = useState(false);
  return (
    <FieldFrame label={label} hint={hint} error={error} labelAside={labelAside} {...ids}>
      <div className="relative">
        <input
          id={ids.id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={`${inputClass(error)} pr-14`}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[10px] text-muted hover:text-ink"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </FieldFrame>
  );
}

export function SelectField({
  label,
  children,
  className = "",
  ...select
}: { label: string } & ComponentProps<"select">) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <select
        id={id}
        className="min-h-11 w-full min-w-0 cursor-pointer rounded-[10px] border border-line-strong bg-paper px-3 text-[15px] text-ink hover:border-pencil"
        {...select}
      >
        {children}
      </select>
    </div>
  );
}
