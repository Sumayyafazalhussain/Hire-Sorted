"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Button, linkClass } from "@/components/ui/button";
import { FieldError } from "@/components/ui/fields";

const LENGTH = 6;
const RESEND_WAIT = 30;
const empty = () => Array<string>(LENGTH).fill("");

export function VerifyFormWithEmail() {
  const email = useSearchParams().get("email");
  return <VerifyForm email={email} />;
}

export function VerifyForm({ email }: { email: string | null }) {
  const router = useRouter();
  const id = useId();
  const [digits, setDigits] = useState(empty);
  const [error, setError] = useState<string>();
  const [resent, setResent] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  // Next.js keeps this page alive after you leave it. Start fresh next time.
  useLayoutEffect(() => {
    return () => {
      setDigits(empty());
      setError(undefined);
      setResent(false);
      setWait(0);
      setBusy(false);
    };
  }, []);

  // Count down before another code can be sent.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const focusBox = (index: number) => {
    const box = boxes.current[Math.max(0, Math.min(LENGTH - 1, index))];
    box?.focus();
    box?.select();
  };

  /** Puts digits into the boxes from a position, for typing and pasting. */
  function fill(from: number, text: string) {
    const incoming = text.replace(/\D/g, "").split("");
    if (incoming.length === 0) return;
    const next = [...digits];
    // A whole code pasted or filled in by the phone starts at the first box.
    const start = incoming.length >= LENGTH ? 0 : from;
    incoming.slice(0, LENGTH - start).forEach((d, i) => (next[start + i] = d));
    setDigits(next);
    setError(undefined);
    const firstEmpty = next.findIndex((d) => d === "");
    if (firstEmpty === -1) {
      focusBox(LENGTH - 1);
      // Every box is filled: check the code straight away.
      requestAnimationFrame(() => formRef.current?.requestSubmit());
    } else {
      focusBox(start + incoming.length);
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = "";
      } else if (index > 0) {
        next[index - 1] = "";
        focusBox(index - 1);
      }
      setDigits(next);
    } else if (event.key === "Delete") {
      event.preventDefault();
      const next = [...digits];
      next[index] = "";
      setDigits(next);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusBox(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusBox(LENGTH - 1);
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const filled = digits.filter(Boolean).length;
    if (filled < LENGTH) {
      setError(
        filled === 0
          ? "Enter the 6 digits from the email."
          : `Enter all 6 digits. ${LENGTH - filled} ${LENGTH - filled === 1 ? "is" : "are"} still empty.`,
      );
      return focusBox(digits.findIndex((d) => d === ""));
    }
    setError(undefined);
    // No database yet: any 6 digits work. Next, set up the workspace.
    setBusy(true);
    setTimeout(() => router.push("/create-workspace"), 500);
  }

  return (
    <>
      <p className="mt-2 text-muted">
        We sent a 6-digit code to{" "}
        {email ? <strong className="break-all text-ink">{email}</strong> : "your email address"}.
        Enter it below to finish creating your account.
      </p>

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="mt-8 flex flex-col gap-6"
      >
        <fieldset
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className="flex flex-col gap-2"
        >
          <legend className="mb-2 text-[15px] font-bold">6-digit code</legend>
          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((digit, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                name={`digit-${i + 1}`}
                aria-label={`Digit ${i + 1} of ${LENGTH}`}
                inputMode="numeric"
                pattern="[0-9]*"
                // The first box lets the phone offer the code from the email.
                autoComplete={i === 0 ? "one-time-code" : "off"}
                maxLength={i === 0 ? LENGTH : 2}
                value={digit}
                disabled={busy}
                aria-invalid={error && !digit ? true : undefined}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === "") {
                    const next = [...digits];
                    next[i] = "";
                    setDigits(next);
                    return;
                  }
                  // Typing over a filled box keeps only the new digit.
                  const typed = value.length > 1 && value.length < LENGTH ? value.replace(digit, "") : value;
                  fill(i, typed);
                }}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={(e) => handlePaste(i, e)}
                onFocus={(e) => e.target.select()}
                className={`aspect-[4/5] w-full min-w-0 rounded-xl border-2 bg-paper text-center text-[28px] font-bold tabular-nums text-ink caret-pen transition-[border-color,background-color,box-shadow] duration-150 focus-visible:border-pen focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pen/20 disabled:bg-mist disabled:text-muted sm:text-[32px] ${
                  error && !digit
                    ? "border-danger bg-danger-tint/40"
                    : digit
                      ? "border-ink-soft"
                      : "border-line-strong hover:border-pencil"
                }`}
              />
            ))}
          </div>
          {error ? (
            <FieldError id={`${id}-error`}>{error}</FieldError>
          ) : (
            <p id={`${id}-hint`} className="text-sm text-muted">
              You can paste the whole code at once.
            </p>
          )}
        </fieldset>

        <Button type="submit" size="lg" full busy={busy} busyLabel="Checking the code…">
          Verify email
        </Button>
      </form>

      <div className="mt-6 flex flex-col gap-3 text-[15px]">
        <p className="text-muted">
          Didn’t get it? Check your spam folder, or{" "}
          {wait > 0 ? (
            <span className="text-ink">send a new code in {wait}s</span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setResent(true);
                setWait(RESEND_WAIT);
                setDigits(empty());
                focusBox(0);
              }}
              className={linkClass}
            >
              send a new code
            </button>
          )}
          .
        </p>
        <p role="status" className="text-ink empty:hidden">
          {resent ? "We sent a new code. It may take a minute to arrive." : ""}
        </p>
        <Link href="/signup" className={`self-start ${linkClass}`}>
          Use a different email
        </Link>
      </div>
    </>
  );
}
