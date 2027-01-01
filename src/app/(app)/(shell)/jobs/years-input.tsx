import type { Ref } from "react";

export function YearsInput({
  label,
  value,
  invalid,
  onChange,
  inputRef,
}: {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <input
      ref={inputRef}
      aria-label={label}
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))}
      aria-invalid={invalid || undefined}
      placeholder="0"
      className={`min-h-12 w-20 rounded-[10px] border bg-paper px-3 text-center text-base tabular-nums focus-visible:outline-offset-0 ${
        invalid ? "border-danger" : "border-line-strong hover:border-pencil"
      }`}
    />
  );
}
