import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "sm" | "md" | "lg";

type Style = { variant?: Variant; size?: Size; full?: boolean };

const variants: Record<Variant, string> = {
  primary: "bg-pen text-white font-bold shadow-sm hover:bg-pen-dark",
  secondary:
    "bg-paper text-ink border border-line-strong hover:border-pencil hover:bg-mist",
  quiet: "text-pen font-bold hover:bg-pen-tint",
  danger: "bg-paper text-danger border border-line-strong font-bold hover:border-danger hover:bg-danger-tint",
};

const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-[15px]",
  lg: "min-h-12 px-6 text-base",
};

export function buttonClass({ variant = "primary", size = "md", full = false }: Style = {}) {
  return [
    "inline-flex select-none items-center justify-center gap-2 rounded-[10px] text-center",
    "transition-[background-color,border-color,color,transform,box-shadow] duration-150",
    "active:translate-y-px disabled:opacity-55 disabled:active:translate-y-0",
    variants[variant],
    sizes[size],
    full ? "w-full" : "",
  ].join(" ");
}

/** A small spinning ring, shown in a button while it works. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`spin shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Button({
  variant,
  size,
  full,
  busy = false,
  busyLabel,
  className = "",
  type = "button",
  disabled,
  children,
  ...props
}: ComponentProps<"button"> &
  Style & {
    /** Shows a spinner and blocks clicks while something is happening. */
    busy?: boolean;
    busyLabel?: ReactNode;
  }) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${buttonClass({ variant, size, full })} ${className}`}
      {...props}
    >
      {busy ? <Spinner /> : null}
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  full,
  className = "",
  ...props
}: ComponentProps<typeof Link> & Style) {
  return <Link className={`${buttonClass({ variant, size, full })} ${className}`} {...props} />;
}

/** Text links in the app's pen blue, underlined on hover. */
export const linkClass =
  "font-bold text-pen underline-offset-[3px] decoration-2 hover:text-pen-dark hover:underline";
