"use client";

import { useRef, useState, type FormEvent } from "react";
import { CheckIcon, CircleIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { PasswordField, Switch, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { checkEmail, passwordIsStrong, passwordRules } from "@/lib/validation";
import { SaveBar, SettingRow, SettingsPanel } from "./settings-panel";

export function ProfileSettings() {
  const { user, settings, setUser, setSettings } = useStore();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [nameError, setNameError] = useState<string>();
  const [emailOpen, setEmailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmTwoStepOff, setConfirmTwoStepOff] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dirty = name.trim() !== user.name;

  function saveName(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Enter your name. Candidates see it at the end of emails.");
      nameRef.current?.focus();
      return;
    }
    setUser({ ...user, name: name.trim() });
    setName(name.trim());
    toast({ message: "Name saved." });
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Your name" description="Shown in the menu, and at the end of emails you send.">
        <form noValidate onSubmit={saveName} className="flex flex-col gap-4">
          <TextField
            ref={nameRef}
            label="Full name"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(undefined);
            }}
            error={nameError}
            className="sm:max-w-md"
          />
          <SaveBar
            dirty={dirty}
            saveLabel="Save name"
            onDiscard={() => {
              setName(user.name);
              setNameError(undefined);
            }}
          />
        </form>
      </SettingsPanel>

      <SettingsPanel title="Sign-in">
        <SettingRow
          label="Email"
          value={<span className="break-all">{user.email}</span>}
          action={
            <Button variant="secondary" size="sm" onClick={() => setEmailOpen(true)} className="max-sm:w-full">
              Change email
            </Button>
          }
        />
        <div className="border-t border-line-soft" />
        <SettingRow
          label="Password"
          value="Last changed 3 months ago"
          action={
            <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)} className="max-sm:w-full">
              Change password
            </Button>
          }
        />
        <div className="border-t border-line-soft" />
        <Switch
          label="Two-step sign-in"
          description="When you log in on a new device, we also email you a 6-digit code. Someone who learns your password still can’t get in."
          checked={settings.twoStep}
          onChange={(on) => {
            if (on) {
              setSettings({ ...settings, twoStep: true });
              toast({ message: "Two-step sign-in is on." });
            } else {
              setConfirmTwoStepOff(true);
            }
          }}
        />
      </SettingsPanel>

      <EmailDialog open={emailOpen} onClose={() => setEmailOpen(false)} />
      <PasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ConfirmDialog
        open={confirmTwoStepOff}
        title="Turn off two-step sign-in?"
        confirmLabel="Turn it off"
        danger
        onConfirm={() => {
          setSettings({ ...settings, twoStep: false });
          setConfirmTwoStepOff(false);
          toast({ message: "Two-step sign-in is off." });
        }}
        onCancel={() => setConfirmTwoStepOff(false)}
      >
        <p>Your password alone will be enough to log in. Candidates’ CVs are better protected with it on.</p>
      </ConfirmDialog>
    </div>
  );
}

/** New email, current password, then the code we send to the new address. */
function EmailDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Change your email">
      {open ? <EmailForm onDone={onClose} /> : null}
    </Dialog>
  );
}

function EmailForm({ onDone }: { onDone: () => void }) {
  const { user, setUser } = useStore();
  const toast = useToast();
  const [step, setStep] = useState<"details" | "code">("details");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string }>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  function sendCode(event: FormEvent) {
    event.preventDefault();
    const next = {
      email:
        checkEmail(email) ??
        (email.trim().toLowerCase() === user.email.toLowerCase() ? "This is already your email." : undefined),
      password: password ? undefined : "Enter your current password.",
    };
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setStep("code");
      requestAnimationFrame(() => codeRef.current?.focus());
    }, 700);
  }

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: "Enter the 6 numbers from the email." });
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setUser({ ...user, email: email.trim() });
      toast({ message: `Your email is now ${email.trim()}.` });
      onDone();
    }, 600);
  }

  if (step === "code") {
    return (
      <form noValidate onSubmit={confirm} className="flex flex-col gap-5">
        <p className="text-[15px]">
          We sent a 6-digit code to <span className="break-all font-bold">{email.trim()}</span>. Your email changes once
          you enter it.
        </p>
        <TextField
          ref={codeRef}
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ""));
            setErrors({});
          }}
          error={errors.code}
          className="max-w-48 text-center text-[20px] tracking-[0.3em] tabular-nums"
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variant="quiet" onClick={() => setStep("details")}>
            Use a different email
          </Button>
          <Button type="submit" busy={busy} busyLabel="Checking…">
            Confirm new email
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form noValidate onSubmit={sendCode} className="flex flex-col gap-5">
      <p className="text-[15px] text-muted">
        You log in with this email, and HireSorted writes to you there. Your current email is{" "}
        <span className="break-all text-ink">{user.email}</span>.
      </p>
      <TextField
        ref={emailRef}
        label="New email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setErrors((x) => ({ ...x, email: undefined }));
        }}
        error={errors.email}
      />
      <PasswordField
        ref={passwordRef}
        label="Current password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setErrors((x) => ({ ...x, password: undefined }));
        }}
        error={errors.password}
        hint="So nobody else can change it if you leave your computer unlocked."
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} busyLabel="Sending the code…">
          Send code
        </Button>
      </div>
    </form>
  );
}

function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Change your password">
      {open ? <PasswordForm onDone={onClose} /> : null}
    </Dialog>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [busy, setBusy] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  function update(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = {
      current: values.current ? undefined : "Enter your current password.",
      next: passwordIsStrong(values.next)
        ? values.next === values.current
          ? "Choose a password you haven’t used here before."
          : undefined
        : "Choose a password that meets both rules below.",
      confirm: values.confirm === values.next ? undefined : "The two new passwords are different. Type it again.",
    };
    setErrors(found);
    if (found.current) return currentRef.current?.focus();
    if (found.next) return nextRef.current?.focus();
    if (found.confirm) return confirmRef.current?.focus();
    setBusy(true);
    setTimeout(() => {
      toast({ message: "Password changed. You were logged out on your other devices." });
      onDone();
    }, 700);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <PasswordField
        ref={currentRef}
        label="Current password"
        autoComplete="current-password"
        value={values.current}
        onChange={(e) => update("current", e.target.value)}
        error={errors.current}
      />
      <PasswordField
        ref={nextRef}
        label="New password"
        autoComplete="new-password"
        value={values.next}
        onChange={(e) => update("next", e.target.value)}
        error={errors.next}
        hint={
          <ul className="flex flex-col gap-1 pt-0.5">
            {passwordRules.map((rule) => {
              const met = rule.test(values.next);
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
        autoComplete="new-password"
        value={values.confirm}
        onChange={(e) => update("confirm", e.target.value)}
        error={errors.confirm}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} busyLabel="Changing…">
          Change password
        </Button>
      </div>
    </form>
  );
}
