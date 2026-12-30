"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ArrowLeftIcon, CheckIcon, CircleIcon } from "@/components/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import { FieldError, PasswordField } from "@/components/ui/fields";
import { passwordIsStrong, passwordRules } from "@/lib/validation";
import { resetPassword } from "../actions";

type Field = "password" | "confirm";
type Errors = Partial<Record<Field, string>>;

/** The reset link's code is in the page address, which is only known in the browser. */
export function ResetPasswordFromLink() {
  const tokenHash = useSearchParams().get("token_hash");
  return <ResetPasswordForm tokenHash={tokenHash} />;
}

export function ResetPasswordForm({ tokenHash, loading = false }: { tokenHash: string | null; loading?: boolean }) {
  const [values, setValues] = useState<Record<Field, string>>({ password: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [state, setState] = useState<"form" | "expired" | "done">("form");
  const [busy, startTransition] = useTransition();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Next.js keeps this page alive after you leave it. Never keep passwords.
  useLayoutEffect(() => {
    return () => {
      setValues({ password: "", confirm: "" });
      setFormError(undefined);
    };
  }, []);

  function update(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(undefined);
  }

  function show(next: "expired" | "done") {
    setState(next);
    setValues({ password: "", confirm: "" });
    // Move focus to the new heading, so screen readers announce what happened.
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || loading) return;
    const next: Errors = {
      password: !values.password
        ? "Choose a new password."
        : passwordIsStrong(values.password)
          ? undefined
          : "Choose a password that meets both rules below.",
      confirm: !values.confirm
        ? "Type your new password again."
        : values.confirm === values.password
          ? undefined
          : "The passwords don’t match. Type the same password in both boxes.",
    };
    setErrors(next);
    setFormError(undefined);
    if (next.password) return passwordRef.current?.focus();
    if (next.confirm) return confirmRef.current?.focus();

    // The link is checked only now, not when the page opened: some email
    // scanners open links, and each link works once.
    startTransition(async () => {
      const result = await resetPassword({ tokenHash, password: values.password, confirm: values.confirm });
      if (result.expired) return show("expired");
      if (result.done) return show("done");
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        if (result.fieldErrors.password) passwordRef.current?.focus();
        else if (result.fieldErrors.confirm) confirmRef.current?.focus();
      }
      if (result.error) setFormError(result.error);
    });
  }

  if (state === "done") {
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="text-[30px] font-bold leading-tight outline-none">
          Your password is changed
        </h1>
        <p className="mt-3 leading-relaxed text-muted">
          You’re logged in on this device. We logged you out everywhere else, so use the new
          password there.
        </p>
        <ButtonLink href="/dashboard" size="lg" full className="mt-8">
          Go to the dashboard
        </ButtonLink>
      </>
    );
  }

  if (state === "expired" || (!tokenHash && !loading)) {
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="text-[30px] font-bold leading-tight outline-none">
          {tokenHash || state === "expired" ? "This link has expired" : "This link isn’t complete"}
        </h1>
        <p className="mt-3 leading-relaxed text-muted">
          {tokenHash || state === "expired"
            ? "Each reset link works once, and only for a limited time. This one was already used or is too old."
            : "Part of the link is missing. Open it again from the email, or ask for a new one."}{" "}
          Ask for a new link and use the newest email.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <ButtonLink href="/forgot-password" size="lg" full>
            Send a new link
          </ButtonLink>
          <ButtonLink href="/login" variant="secondary" size="lg" full>
            Back to log in
          </ButtonLink>
        </div>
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
      <h1 ref={headingRef} tabIndex={-1} className="text-[30px] font-bold leading-tight outline-none">
        Choose a new password
      </h1>
      <p className="mt-2 text-muted">
        Use one you don’t use anywhere else. You’ll be logged out on your other devices.
      </p>
      <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
        <PasswordField
          ref={passwordRef}
          label="New password"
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
          label="Type the new password again"
          name="confirm-password"
          autoComplete="new-password"
          value={values.confirm}
          onChange={(e) => update("confirm", e.target.value)}
          error={errors.confirm}
        />
        <div role="alert" className="empty:hidden">
          {formError ? <FieldError>{formError}</FieldError> : null}
        </div>
        <Button type="submit" size="lg" full className="mt-2" busy={busy} busyLabel="Saving…">
          Save new password
        </Button>
      </form>
    </>
  );
}
