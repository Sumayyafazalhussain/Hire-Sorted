"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { AlertIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

export function VerifyFormWithEmail() {
  const email = useSearchParams().get("email");
  return <VerifyForm email={email} />;
}

export function VerifyForm({ email }: { email: string | null }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Start fresh next time.
  useLayoutEffect(() => {
    return () => {
      setCode("");
      setResent(false);
      setBusy(false);
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setError("Enter the 6 digits from the email.");
      return inputRef.current?.focus();
    }
    setError(undefined);
    // No database yet: any 6 digits work. Creating a workspace comes next;
    // until that screen is built, go to the dashboard.
    setBusy(true);
    router.push("/dashboard");
  }

  return (
    <>
      <p className="mt-2 text-muted">
        We sent a 6-digit code to{" "}
        {email ? <strong className="break-all text-ink">{email}</strong> : "your email address"}.
        Enter it below to finish creating your account.
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-code`} className="text-[15px] font-bold">
            6-digit code
          </label>
          <input
            ref={inputRef}
            id={`${id}-code`}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (error) setError(undefined);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={`min-h-14 w-full rounded-[10px] border bg-paper px-4 text-[26px] font-bold tracking-[0.4em] tabular-nums focus-visible:outline-offset-0 ${
              error ? "border-danger" : "border-line-strong hover:border-pencil"
            }`}
          />
          {error ? (
            <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-danger">
              <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}
        </div>

        <Button type="submit" size="lg" full disabled={busy}>
          {busy ? "Checking…" : "Verify email"}
        </Button>
      </form>

      <div className="mt-6 flex flex-col gap-3 text-[15px]">
        <p className="text-muted">
          Didn’t get it? Check your spam folder, or{" "}
          <button
            type="button"
            onClick={() => setResent(true)}
            className="font-bold text-pen underline-offset-2 hover:text-pen-dark hover:underline"
          >
            send a new code
          </button>
          .
        </p>
        <p role="status" className="text-ink">
          {resent ? "We sent a new code. It may take a minute to arrive." : ""}
        </p>
        <Link href="/signup" className="self-start font-bold text-pen hover:text-pen-dark">
          Use a different email
        </Link>
      </div>
    </>
  );
}
