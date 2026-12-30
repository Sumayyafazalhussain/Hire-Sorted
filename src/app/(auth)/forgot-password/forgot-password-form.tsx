"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ArrowLeftIcon } from "@/components/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import { FieldError, TextField } from "@/components/ui/fields";
import { checkEmail } from "@/lib/validation";
import { forgotPassword } from "../actions";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const emailRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Start fresh next time.
  useLayoutEffect(() => {
    return () => {
      setSentTo(null);
      setFormError(undefined);
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = checkEmail(email);
    setError(problem);
    setFormError(undefined);
    if (problem) return emailRef.current?.focus();
    // Supabase emails a link if the address has an account. The next screen
    // reads the same either way, so this page can't be used to check emails.
    startTransition(async () => {
      const result = await forgotPassword({ email });
      if (result.fieldErrors?.email) {
        setError(result.fieldErrors.email);
        return emailRef.current?.focus();
      }
      if (result.error) return setFormError(result.error);
      setSentTo(email.trim());
    });
  }

  if (sentTo) {
    return (
      <>
        <h1 className="text-[30px] font-bold leading-tight">Check your email</h1>
        <p className="mt-3 leading-relaxed text-muted">
          If there’s an account for <strong className="break-all text-ink">{sentTo}</strong>,
          we’ve sent it a link to set a new password. The link works once.
        </p>
        <p className="mt-3 leading-relaxed text-muted">
          Nothing there? Check your spam folder, or wait a minute and ask again.
        </p>
        <ButtonLink href="/login" variant="secondary" size="lg" full className="mt-8">
          Back to log in
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <Link
        href="/login"
        className="-ml-1 mb-6 inline-flex items-center gap-1 text-[15px] font-bold text-pen hover:text-pen-dark"
      >
        <ArrowLeftIcon width={18} height={18} />
        Back to log in
      </Link>
      <h1 className="text-[30px] font-bold leading-tight">Reset your password</h1>
      <p className="mt-2 text-muted">
        Enter the email you log in with. We’ll send you a link to set a new password.
      </p>
      <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
        <TextField
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(undefined);
            setFormError(undefined);
          }}
          error={error}
        />
        <div role="alert" className="empty:hidden">
          {formError ? <FieldError>{formError}</FieldError> : null}
        </div>
        <Button type="submit" size="lg" full className="mt-2" busy={busy} busyLabel="Sending the link…">
          Send reset link
        </Button>
      </form>
    </>
  );
}
