"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, TextField } from "@/components/ui/fields";
import { checkEmail, checkFullName } from "@/lib/validation";
import { signUp } from "../actions";

type Field = "name" | "email";
type Errors = Partial<Record<Field, string>>;

const order: Field[] = ["name", "email"];

export function SignupForm() {
  const [values, setValues] = useState<Record<Field, string>>({ name: "", email: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Take away an old
  // message, so it isn't there when you come back.
  useLayoutEffect(() => {
    return () => setFormError(undefined);
  }, []);

  function update(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    // Once a mistake is fixed, take its message away.
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(undefined);
  }

  const refs = { name: nameRef, email: emailRef };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {
      name: checkFullName(values.name),
      email: checkEmail(values.email),
    };
    setErrors(next);
    setFormError(undefined);
    const firstProblem = order.find((field) => next[field]);
    if (firstProblem) return refs[firstProblem].current?.focus();

    // The server creates the account and emails the code, then opens the
    // code page, which also asks for a password. Choosing it there means only
    // the person who can read the email can set it. Whether or not the email already has an account, the next
    // page is the same.
    startTransition(async () => {
      const result = await signUp(values);
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        const field = order.find((f) => result.fieldErrors?.[f]);
        if (field) refs[field].current?.focus();
      }
      if (result.error) setFormError(result.error);
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
      <TextField
        ref={nameRef}
        label="Full name"
        name="name"
        autoComplete="name"
        value={values.name}
        onChange={(e) => update("name", e.target.value)}
        error={errors.name}
      />
      <TextField
        ref={emailRef}
        label="Work email"
        type="email"
        name="email"
        autoComplete="email"
        value={values.email}
        onChange={(e) => update("email", e.target.value)}
        error={errors.email}
      />
      <div className="mt-2 flex flex-col gap-3">
        <div role="alert" className="empty:hidden">
          {formError ? <FieldError>{formError}</FieldError> : null}
        </div>
        <Button type="submit" size="lg" full disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-sm text-muted">
          Next, we’ll email you a 6-digit code. You choose your password after that.
        </p>
      </div>
    </form>
  );
}
