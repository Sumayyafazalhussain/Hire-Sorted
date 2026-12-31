"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { logOut } from "@/app/(app)/actions";
import { PasswordRules } from "@/components/password-rules";
import { Button, ButtonLink, linkClass } from "@/components/ui/button";
import { FieldError, PasswordField, TextField } from "@/components/ui/fields";
import { checkConfirmation, checkFullName, checkNewPassword } from "@/lib/validation";
import { chooseFirstPassword, resendCode, verifyCode } from "../actions";

const LENGTH = 6;
// Supabase emails the same address at most once a minute.
const RESEND_WAIT = 60;
const empty = () => Array<string>(LENGTH).fill("");

const noValues = { name: "", password: "", confirm: "" };

type Field = keyof typeof noValues;
type Errors = Partial<Record<Field, string>>;

/**
 * The code and the password together, to finish signing up.
 *
 * `email` is null while the page is loading (`loading`), or when the sign-up
 * is too old to finish here (no `loading`). `askName` is for a browser that
 * doesn't have the name from sign up. `confirmed` means the code was already
 * accepted, so only the password is left.
 */
export function VerifyForm({
  email,
  askName,
  confirmed = false,
  loading = false,
}: {
  email: string | null;
  askName: boolean;
  confirmed?: boolean;
  loading?: boolean;
}) {
  const id = useId();
  const [digits, setDigits] = useState(empty);
  // About the code only.
  const [error, setError] = useState<string>();
  const [values, setValues] = useState(noValues);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [status, setStatus] = useState("");
  // A code was sent a moment ago, so wait before offering another.
  const [wait, setWait] = useState(RESEND_WAIT);
  const [busy, startTransition] = useTransition();
  const [sending, startSending] = useTransition();
  const [expired, setExpired] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const codeDone = confirmed || accepted;
  // The name from sign up is kept for an hour. If it runs out while this page
  // is open, the server asks for it.
  const [nameMissing, setNameMissing] = useState(false);
  const showName = askName || nameMissing;
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  // Next.js keeps this page alive after you leave it. Start fresh next time,
  // and never keep passwords.
  useLayoutEffect(() => {
    // The wait before another code keeps running: Supabase still counts it.
    return () => {
      setDigits(empty());
      setError(undefined);
      setValues(noValues);
      setErrors({});
      setFormError(undefined);
      setStatus("");
      setExpired(false);
      setAccepted(false);
      setNameMissing(false);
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
      // Every box is filled: go on to the next field.
      (showName ? nameRef : passwordRef).current?.focus();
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

  function update(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(undefined);
  }

  function focusFirstProblem(found: Errors) {
    if (found.name) return nameRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();
    if (found.confirm) return confirmRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || loading) return;
    const filled = digits.filter(Boolean).length;
    const codeProblem =
      codeDone || filled === LENGTH
        ? undefined
        : filled === 0
          ? "Enter the 6 digits from the email."
          : `Enter all 6 digits. ${LENGTH - filled} ${LENGTH - filled === 1 ? "is" : "are"} still empty.`;
    const found: Errors = {
      name: showName ? checkFullName(values.name) : undefined,
      password: values.password ? checkNewPassword(values.password) : "Choose a password.",
      confirm: checkConfirmation(values.password, values.confirm),
    };
    setError(codeProblem);
    setErrors(found);
    setFormError(undefined);
    if (codeProblem) return focusBox(digits.findIndex((d) => d === ""));
    if (found.name || found.password || found.confirm) return focusFirstProblem(found);

    // The server checks the password rules, then the code, then saves the
    // password and opens workspace setup.
    startTransition(async () => {
      const result = codeDone
        ? await chooseFirstPassword(values)
        : await verifyCode({ code: digits.join(""), ...values });
      if (result.expired) return setExpired(true);
      if (result.confirmed) {
        setAccepted(true);
        requestAnimationFrame(() => headingRef.current?.focus());
      }
      if (result.fieldErrors) {
        const { code, ...rest } = result.fieldErrors;
        setErrors(rest);
        if (rest.name) setNameMissing(true);
        if (code) {
          setError(code);
          setDigits(empty());
          requestAnimationFrame(() => focusBox(0));
        } else {
          requestAnimationFrame(() => focusFirstProblem(rest));
        }
      }
      if (result.error) setFormError(result.error);
    });
  }

  function sendNewCode() {
    setStatus("");
    startSending(async () => {
      const result = await resendCode();
      if (result.expired) return setExpired(true);
      if (result.error) return setStatus(result.error);
      setStatus("We sent a new code. It may take a minute to arrive.");
      setWait(RESEND_WAIT);
      setDigits(empty());
      setError(undefined);
      focusBox(0);
    });
  }

  if (expired || (!email && !loading)) {
    return (
      <>
        <h1 className="text-[30px] font-bold leading-tight">Check your email</h1>
        <p className="mt-2 text-muted">
          This page has expired. Sign up again to get a new code. If you already finished signing
          up, log in instead.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <ButtonLink href="/signup" size="lg" full>
            Sign up again
          </ButtonLink>
          <ButtonLink href="/login" variant="secondary" size="lg" full>
            Log in
          </ButtonLink>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="text-[30px] font-bold leading-tight outline-none">
        {codeDone ? "Choose your password" : "Check your email"}
      </h1>
      {codeDone ? (
        <p className="mt-2 text-muted">
          {email ? <strong className="break-all text-ink">{email}</strong> : "Your email address"} is
          confirmed. Choose a password to finish creating your account.
        </p>
      ) : (
        <p className="mt-2 text-muted">
          We sent a 6-digit code to{" "}
          {email ? <strong className="break-all text-ink">{email}</strong> : "your email address"}.
          Enter it below and choose a password to finish creating your account.
        </p>
      )}

      <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
        {/* Tells password managers which account the new password is for. */}
        <input type="email" name="email" autoComplete="username" value={email ?? ""} readOnly hidden />
        {codeDone ? null : (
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
        )}

        {showName ? (
          <TextField
            ref={nameRef}
            label="Full name"
            name="name"
            autoComplete="name"
            value={values.name}
            onChange={(e) => update("name", e.target.value)}
            error={errors.name}
          />
        ) : null}
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="new-password"
          autoComplete="new-password"
          value={values.password}
          onChange={(e) => update("password", e.target.value)}
          error={errors.password}
          hint={<PasswordRules password={values.password} />}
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

        <div role="alert" className="empty:hidden">
          {formError ? <FieldError>{formError}</FieldError> : null}
        </div>
        <Button
          type="submit"
          size="lg"
          full
          busy={busy}
          busyLabel={codeDone ? "Saving…" : "Checking the code…"}
        >
          Finish creating account
        </Button>
      </form>

      {codeDone ? (
        <form action={logOut} className="mt-6 text-[15px]">
          <button type="submit" className={linkClass}>
            Log out
          </button>
        </form>
      ) : (
        <div className="mt-6 flex flex-col gap-3 text-[15px]">
          <p className="text-muted">
            Didn’t get it? Check your spam folder, or{" "}
            {wait > 0 ? (
              <span className="text-ink">send a new code in {wait}s</span>
            ) : (
              <button
                type="button"
                onClick={sendNewCode}
                disabled={sending || loading}
                className={`${linkClass} disabled:opacity-60`}
              >
                {sending ? "sending a new code…" : "send a new code"}
              </button>
            )}
            .
          </p>
          <p role="status" className="text-ink empty:hidden">
            {status}
          </p>
          <Link href="/signup" className={`self-start ${linkClass}`}>
            Use a different email
          </Link>
        </div>
      )}
    </>
  );
}
