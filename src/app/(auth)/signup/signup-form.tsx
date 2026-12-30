"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { CheckIcon, CircleIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError, PasswordField, TextField } from "@/components/ui/fields";
import { checkEmail, passwordIsStrong, passwordRules } from "@/lib/validation";
import { signUp } from "../actions";

type Field = "name" | "email" | "password" | "confirm";
type Errors = Partial<Record<Field, string>>;

const order: Field[] = ["name", "email", "password", "confirm"];

export function SignupForm() {
  const [values, setValues] = useState<Record<Field, string>>({
    name: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Clear the passwords
  // then, so they are not there when you come back.
  useLayoutEffect(() => {
    return () => {
      setValues((v) => ({ ...v, password: "", confirm: "" }));
      setFormError(undefined);
    };
  }, []);

  function update(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    // Once a mistake is fixed, take its message away.
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(undefined);
  }

  const refs = { name: nameRef, email: emailRef, password: passwordRef, confirm: confirmRef };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {
      name: values.name.trim() ? undefined : "Enter your full name.",
      email: checkEmail(values.email),
      password: !values.password
        ? "Choose a password."
        : passwordIsStrong(values.password)
          ? undefined
          : "Choose a password that meets both rules below.",
      confirm: !values.confirm
        ? "Type your password again."
        : values.confirm === values.password
          ? undefined
          : "The passwords don’t match. Type the same password in both boxes.",
    };
    setErrors(next);
    setFormError(undefined);
    const firstProblem = order.find((field) => next[field]);
    if (firstProblem) return refs[firstProblem].current?.focus();

    // The server creates the account and emails the code, then opens the
    // code page. Whether or not the email already has an account, the next
    // page is the same.
    startTransition(async () => {
      const result = await signUp({ name: values.name, email: values.email, password: values.password });
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        const field = order.find((f) => result.fieldErrors?.[f as keyof typeof result.fieldErrors]);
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
      <PasswordField
        ref={passwordRef}
        label="Password"
        name="new-password"
        autoComplete="new-password"
        value={values.password}
        onChange={(e) => update("password", e.target.value)}
        error={errors.password}
        hint={
          <ul className="flex flex-col gap-1 pt-0.5">
            {passwordRules.map((rule) => {
              const met = rule.test(values.password);
              return (
                <li key={rule.id} className="flex items-center gap-2">
                  {met ? (
                    <CheckIcon width={16} height={16} className="text-status-hired" />
                  ) : (
                    <CircleIcon width={16} height={16} className="text-pencil" />
                  )}
                  <span className={met ? "text-ink" : undefined}>{rule.label}</span>
                  <span className="sr-only">{met ? "(done)" : "(not yet)"}</span>
                </li>
              );
            })}
          </ul>
        }
      />
      <PasswordField
        ref={confirmRef}
        label="Confirm password"
        name="confirm-password"
        autoComplete="new-password"
        value={values.confirm}
        onChange={(e) => update("confirm", e.target.value)}
        error={errors.confirm}
      />
      <div className="mt-2 flex flex-col gap-3">
        <div role="alert" className="empty:hidden">
          {formError ? <FieldError>{formError}</FieldError> : null}
        </div>
        <Button type="submit" size="lg" full disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-sm text-muted">
          Next, we’ll email you a 6-digit code to check the address is yours.
        </p>
      </div>
    </form>
  );
}
