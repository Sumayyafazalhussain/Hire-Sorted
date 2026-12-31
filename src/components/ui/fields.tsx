"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import {
  AlertIcon,
  ChevronDownIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  SearchIcon,
} from "@/components/icons";

type FieldProps = {
  label: string;
  /** Shown under the field, for example the password rules. */
  hint?: ReactNode;
  error?: string;
  /** Shown on the right of the label, for example "Forgot password?". */
  labelAside?: ReactNode;
  /** Adds "(optional)" after the label. */
  optional?: boolean;
};

export const controlClass =
  "w-full rounded-[10px] border bg-paper text-base text-ink placeholder:text-pencil " +
  "transition-[border-color,box-shadow] duration-150 focus-visible:outline-offset-0";

function borderClass(error?: string) {
  return error ? "border-danger" : "border-line-strong hover:border-pencil";
}

// Pages stay in the document after you leave them, so ids must be unique:
// useId gives every field its own.
function useFieldIds(hint?: ReactNode, error?: string) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");
  return { id, hintId, errorId, describedBy: describedBy || undefined };
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-danger">
      <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
      {children}
    </p>
  );
}

function FieldFrame({
  id,
  label,
  labelAside,
  optional,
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
          {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
        </label>
        {labelAside}
      </div>
      {children}
      {hint ? (
        <div id={hintId} className="text-sm text-muted">
          {hint}
        </div>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  labelAside,
  optional,
  className = "",
  ...input
}: FieldProps & ComponentProps<"input">) {
  const ids = useFieldIds(hint, error);
  return (
    <FieldFrame
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      optional={optional}
      {...ids}
    >
      <input
        id={ids.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={`${controlClass} ${borderClass(error)} min-h-12 px-3.5 ${className}`}
        {...input}
      />
    </FieldFrame>
  );
}

export function TextArea({
  label,
  hint,
  error,
  labelAside,
  optional,
  className = "",
  ...textarea
}: FieldProps & ComponentProps<"textarea">) {
  const ids = useFieldIds(hint, error);
  return (
    <FieldFrame
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      optional={optional}
      {...ids}
    >
      <textarea
        id={ids.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={`${controlClass} ${borderClass(error)} min-h-32 px-3.5 py-3 leading-relaxed ${className}`}
        {...textarea}
      />
    </FieldFrame>
  );
}

export function PasswordField({
  label,
  hint,
  error,
  labelAside,
  optional,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "type">) {
  const ids = useFieldIds(hint, error);
  const [visible, setVisible] = useState(false);
  return (
    <FieldFrame
      label={label}
      hint={hint}
      error={error}
      labelAside={labelAside}
      optional={optional}
      {...ids}
    >
      <div className="relative">
        <input
          id={ids.id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={`${controlClass} ${borderClass(error)} min-h-12 px-3.5 pr-14`}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          title={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-1 right-1 flex w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-desk hover:text-ink"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </FieldFrame>
  );
}

/** A dropdown. The label sits above it in small text, for filter bars. */
export function SelectField({
  label,
  children,
  className = "",
  strongLabel = false,
  error,
  ...select
}: {
  label: string;
  strongLabel?: boolean;
  error?: string;
} & ComponentProps<"select">) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className={strongLabel ? "text-[15px] font-bold" : "text-sm text-muted"}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${controlClass} ${borderClass(error)} ${strongLabel ? "min-h-12" : "min-h-11"} min-w-0 appearance-none truncate pl-3 pr-10 text-[15px] disabled:cursor-not-allowed disabled:bg-desk disabled:text-muted`}
          {...select}
        >
          {children}
        </select>
        <ChevronDownIcon
          width={18}
          height={18}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        />
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

/** A search box with a clear button. */
export function SearchField({
  label,
  value,
  onValueChange,
  className = "",
  ...input
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
} & Omit<ComponentProps<"input">, "value" | "onChange">) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <div className="relative">
        <SearchIcon
          width={18}
          height={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className={`${controlClass} ${borderClass()} min-h-11 pl-10 pr-10 text-[15px] [&::-webkit-search-cancel-button]:hidden`}
          {...input}
        />
        {value ? (
          <button
            type="button"
            onClick={() => onValueChange("")}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-desk hover:text-ink"
          >
            <CloseIcon width={16} height={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Checkbox({
  label,
  hideLabel = false,
  className = "",
  ...input
}: { label: ReactNode; hideLabel?: boolean } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label
      className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2.5 text-[15px] ${className}`}
    >
      <input type="checkbox" className="size-[18px] shrink-0 cursor-pointer" {...input} />
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
    </label>
  );
}

/** An on and off switch, for settings that take effect straight away. */
export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={id} className="font-bold">
          {label}
        </label>
        {description ? (
          <div id={`${id}-description`} className="text-[15px] text-muted">
            {description}
          </div>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-description` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 after:absolute after:-inset-2 disabled:opacity-55 ${
          checked ? "bg-pen hover:bg-pen-dark" : "bg-line-strong hover:bg-pencil"
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
