"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { CheckIcon, CircleIcon } from "@/components/icons";
import { Badge } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, PasswordField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { passwordIsStrong, passwordRules } from "@/lib/validation";
import { changePassword, saveName } from "./actions";
import { SaveBar, SettingRow, SettingsPanel } from "./settings-panel";

export function ProfileSettings() {
  const { user, setUser } = useStore();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [nameError, setNameError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dirty = name.trim() !== user.name;

  function submitName(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setNameError("Enter your name. Candidates see it at the end of emails.");
      nameRef.current?.focus();
      return;
    }
    startSaving(async () => {
      const result = await saveName({ name });
      if (result.error || !result.name) {
        setNameError(result.error);
        nameRef.current?.focus();
        return;
      }
      setUser({ ...user, name: result.name });
      setName(result.name);
      toast({ message: "Name saved." });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Your name" description="Shown in the menu, and at the end of emails you send.">
        <form noValidate onSubmit={submitName} className="flex flex-col gap-4">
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
            busy={saving}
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
            <span className="flex items-center gap-2 text-[15px] text-muted">
              Change email
              <Badge>Coming later</Badge>
            </span>
          }
        />
        <div className="border-t border-line-soft" />
        <SettingRow
          label="Password"
          value="Changing it logs you out on your other devices."
          action={
            <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)} className="max-sm:w-full">
              Change password
            </Button>
          }
        />
        <div className="border-t border-line-soft" />
        <SettingRow
          label="Two-step sign-in"
          value={
            <span className="text-[15px] text-muted">
              When you log in on a new device, we’ll also email you a 6-digit code. Someone who
              learns your password still can’t get in.
            </span>
          }
          action={<Badge>Coming later</Badge>}
        />
      </SettingsPanel>

      <PasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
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
  const [formError, setFormError] = useState<string>();
  const [busy, startTransition] = useTransition();
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  function update(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setFormError(undefined);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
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
    setFormError(undefined);
    if (found.current) return currentRef.current?.focus();
    if (found.next) return nextRef.current?.focus();
    if (found.confirm) return confirmRef.current?.focus();
    // The server checks the current password, saves the new one and logs out
    // every other device. This one stays logged in.
    startTransition(async () => {
      const result = await changePassword(values);
      if (result.done) {
        toast({ message: "Password changed. You were logged out on your other devices." });
        return onDone();
      }
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        if (result.fieldErrors.current) currentRef.current?.focus();
        else if (result.fieldErrors.next) nextRef.current?.focus();
        else if (result.fieldErrors.confirm) confirmRef.current?.focus();
      }
      if (result.error) setFormError(result.error);
    });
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
      <div role="alert" className="empty:hidden">
        {formError ? <FieldError>{formError}</FieldError> : null}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} busyLabel="Changing…">
          Change password
        </Button>
      </div>
    </form>
  );
}
