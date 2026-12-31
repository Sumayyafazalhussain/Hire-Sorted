"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, PasswordField, TextField } from "@/components/ui/fields";
import { WRONG_LOGIN } from "@/lib/auth-messages";
import { checkEmail } from "@/lib/validation";
import { logIn } from "../actions";

type Errors = { email?: string; password?: string };

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Clear the password
  // then, so it is not there when you come back.
  useLayoutEffect(() => {
    return () => {
      setPassword("");
      setFormError(undefined);
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {
      email: checkEmail(email),
      password: password ? undefined : "Enter your password.",
    };
    setErrors(next);
    setFormError(undefined);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();

    // The server logs in and opens the dashboard, or workspace setup if
    // there's no workspace yet. A wrong email or password gets one message
    // for both, so the page never says which emails have accounts.
    startTransition(async () => {
      const result = await logIn({ email, password });
      if (result.fieldErrors) setErrors(result.fieldErrors);
      if (result.error) {
        setFormError(result.error);
        setPassword("");
        passwordRef.current?.focus();
      }
    });
  }

  return (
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
          setFormError(undefined);
        }}
        error={errors.email}
      />
      <PasswordField
        ref={passwordRef}
        label="Password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setFormError(undefined);
        }}
        error={errors.password}
        labelAside={
          <Link href="/forgot-password" className="text-sm font-bold text-pen hover:text-pen-dark">
            Forgot password?
          </Link>
        }
      />
      <div role="alert" className="empty:hidden">
        {formError ? <FieldError>{formError}</FieldError> : null}
        {/* The same words for every email, so this gives nothing away. */}
        {formError === WRONG_LOGIN ? (
          <p className="mt-1.5 text-sm text-muted">
            If you didn’t finish signing up, use “Forgot password?” to choose a password.
          </p>
        ) : null}
      </div>
      <Button type="submit" size="lg" full disabled={busy} className="mt-2">
        {busy ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
