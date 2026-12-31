"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { LockIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError, PasswordField, SelectField, TextField } from "@/components/ui/fields";
import type { Failed } from "@/lib/inbox-api";
import { checkInboxForm, GMAIL, sendingHostFor, type InboxForm, type InboxFormErrors } from "@/lib/inbox-rules";

export const APP_PASSWORD_HINT = (
  <>
    For Gmail, turn on 2-Step Verification, then{" "}
    <a
      href="https://myaccount.google.com/apppasswords"
      target="_blank"
      rel="noreferrer"
      className="font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen"
    >
      create an app password
    </a>
    . Your normal password won’t work here.
  </>
);

/**
 * The form that connects the company inbox, in setup and in Settings. The
 * password stays in this form until it's sent, and is cleared once it's saved.
 */
export function ConnectInboxForm({
  submitLabel,
  onSubmit,
  other,
  disabled = false,
}: {
  submitLabel: string;
  /** Gives back what went wrong, or null when it's connected. */
  onSubmit: (form: InboxForm) => Promise<Failed | null>;
  /** A second button, such as "Back". */
  other?: ReactNode;
  disabled?: boolean;
}) {
  const [values, setValues] = useState<InboxForm>({ email: "", password: "", ...GMAIL });
  const [errors, setErrors] = useState<InboxFormErrors>({});
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** Follows the reading server until someone changes it. */
  const [ownSending, setOwnSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const hostRef = useRef<HTMLInputElement>(null);
  const smtpHostRef = useRef<HTMLInputElement>(null);
  const smtpPortRef = useRef<HTMLSelectElement>(null);

  function focus(field: keyof InboxForm) {
    const refs = { email: emailRef, password: passwordRef, host: hostRef, smtpHost: smtpHostRef, smtpPort: smtpPortRef };
    refs[field].current?.focus();
  }

  function update(key: keyof InboxForm, value: string) {
    if (key === "smtpHost") setOwnSending(true);
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(key === "host" && !ownSending ? { smtpHost: sendingHostFor(value) } : {}),
    }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setProblem(undefined);
  }

  function show(found: InboxFormErrors) {
    setErrors(found);
    const first = (["email", "password", "host", "smtpHost", "smtpPort"] as const).find((key) => found[key]);
    if (first) focus(first);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || disabled) return;
    setProblem(undefined);
    const { errors: found } = checkInboxForm(values);
    if (found) return show(found);
    setErrors({});
    setBusy(true);
    const failed = await onSubmit(values);
    setBusy(false);
    if (!failed) {
      setValues({ email: "", password: "", ...GMAIL });
      return;
    }
    if (failed.errors) return show(failed.errors);
    setProblem(failed.error);
    if (failed.field) focus(failed.field);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <TextField
        ref={emailRef}
        label="Inbox email address"
        type="email"
        autoComplete="off"
        placeholder="careers@yourcompany.com"
        value={values.email}
        onChange={(e) => update("email", e.target.value)}
        error={errors.email}
      />
      <PasswordField
        ref={passwordRef}
        label="App password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={values.password}
        onChange={(e) => update("password", e.target.value)}
        error={errors.password}
        hint={APP_PASSWORD_HINT}
      />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-[15px] text-muted">
          These are Gmail’s servers. For another provider, use the names from its help pages. Outlook and Microsoft 365
          don’t accept app passwords any more.
        </legend>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
          <TextField
            ref={hostRef}
            label="Server for reading"
            autoCapitalize="none"
            spellCheck={false}
            value={values.host}
            onChange={(e) => update("host", e.target.value)}
            error={errors.host}
          />
          <TextField label="Port" value="993" readOnly tabIndex={-1} className="bg-mist text-muted" />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
          <TextField
            ref={smtpHostRef}
            label="Server for sending"
            autoCapitalize="none"
            spellCheck={false}
            value={values.smtpHost}
            onChange={(e) => update("smtpHost", e.target.value)}
            error={errors.smtpHost}
          />
          <SelectField
            ref={smtpPortRef}
            strongLabel
            label="Port"
            value={values.smtpPort}
            onChange={(e) => update("smtpPort", e.target.value)}
            error={errors.smtpPort}
          >
            <option value="465">465</option>
            <option value="587">587</option>
          </SelectField>
        </div>
      </fieldset>
      <p className="flex items-start gap-2 text-sm text-muted">
        <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
        The password is stored encrypted and is never shown again. Disconnecting the inbox deletes it.
      </p>
      <div role="alert" className="empty:hidden">
        {problem ? <FieldError>{problem}</FieldError> : null}
      </div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {other}
        <Button type="submit" busy={busy} busyLabel="Testing…" disabled={disabled}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
