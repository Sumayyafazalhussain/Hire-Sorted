import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "quiet";
type Size = "md" | "lg";

type Style = { variant?: Variant; size?: Size; full?: boolean };

const variants: Record<Variant, string> = {
  primary: "bg-pen text-white font-bold hover:bg-pen-dark",
  secondary: "bg-paper text-ink border border-line-strong hover:bg-mist",
  quiet: "text-pen font-bold hover:bg-pen-tint",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-[15px]",
  lg: "min-h-12 px-6 text-base",
};

export function buttonClass({ variant = "primary", size = "md", full = false }: Style = {}) {
  return [
    "inline-flex items-center justify-center gap-2 rounded-[10px] text-center transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-60",
    variants[variant],
    sizes[size],
    full ? "w-full" : "",
  ].join(" ");
}

export function Button({
  variant,
  size,
  full,
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & Style) {
  return (
    <button
      type={type}
      className={`${buttonClass({ variant, size, full })} ${className}`}
      {...props}
    />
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
