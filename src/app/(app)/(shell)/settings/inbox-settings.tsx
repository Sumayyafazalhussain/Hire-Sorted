"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { CheckIcon, LockIcon, MailIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { PasswordField, Switch, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { DAILY_EMAIL_LIMIT } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { checkEmail } from "@/lib/validation";
import { SettingRow, SettingsPanel } from "./settings-panel";

const linkClass = "font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen";

/** The company inbox: where CVs arrive, and where emails to candidates go from. */
export function InboxSettings() {
  const { invented, workspace, setWorkspace, sent, settings, setSettings } = useStore();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const connected = workspace.inbox.mode === "connected";
  const sentToday = sent.filter((s) => s.daysAgo === 0 && s.status !== "failed").length;

  if (!connected) {
    return (
      <div className="flex flex-col gap-5">
        <div role="note" className="flex gap-3 rounded-2xl border border-line bg-paper p-4 text-[15px] md:p-5">
          <MailIcon className="mt-0.5 shrink-0 text-muted" />
          <p>
            No inbox is connected, so CVs don’t arrive by themselves and you can’t email candidates.{" "}
            {invented ? (
              <>
                You can still{" "}
                <Link href="/cvs?upload=1" className={linkClass}>
                  upload CVs
                </Link>
                .
              </>
            ) : (
              "Uploading CVs yourself is coming later."
            )}
          </p>
        </div>
        <SettingsPanel
          title="Connect your inbox"
          description="Use the inbox that receives job applications, such as careers@yourcompany.com. HireSorted reads only emails that have CVs attached."
        >
          <ConnectForm
            onConnected={(email) => {
              setWorkspace({ ...workspace, inbox: { mode: "connected", email } });
              toast({ message: `${email} is connected. New CVs will show in Inbox.` });
            }}
          />
        </SettingsPanel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Company inbox">
        <SettingRow
          label="Connected inbox"
          value={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="break-all font-bold">{workspace.inbox.email}</span>
              <span className="inline-flex items-center gap-1 text-sm text-status-hired">
                <CheckIcon width={14} height={14} />
                Working
              </span>
            </span>
          }
        />
        <p className="text-[15px] text-muted">Checked for new CVs every 5 minutes. Last checked 3 minutes ago.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="secondary"
            busy={testing}
            busyLabel="Testing…"
            onClick={() => {
              setTesting(true);
              setTimeout(() => {
                setTesting(false);
                toast({ message: "The connection works. HireSorted can read and send from this inbox." });
              }, 1200);
            }}
          >
            Test connection
          </Button>
          <Button variant="secondary" onClick={() => setPasswordOpen(true)}>
            Update app password
          </Button>
          <Button variant="danger" onClick={() => setConfirmDisconnect(true)}>
            Disconnect
          </Button>
        </div>
      </SettingsPanel>

      <SettingsPanel
        title="Sending emails"
        description="Emails to candidates go from this inbox, so replies come back to it."
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-[15px]">
            <span>Sent today</span>
            <span className="tabular-nums">
              <span className="font-bold">{sentToday}</span> of {DAILY_EMAIL_LIMIT}
            </span>
          </div>
          <div
            role="meter"
            aria-label="Emails sent today"
            aria-valuemin={0}
            aria-valuemax={DAILY_EMAIL_LIMIT}
            aria-valuenow={sentToday}
            className="h-2 overflow-hidden rounded-full bg-desk"
          >
            <div className="h-full rounded-full bg-pen" style={{ width: `${Math.min(100, (sentToday / DAILY_EMAIL_LIMIT) * 100)}%` }} />
          </div>
        </div>
        <p className="text-[15px] text-muted">
          Up to {DAILY_EMAIL_LIMIT} emails a day, one every few seconds, so your company email isn’t marked as spam. The
          count starts again at midnight.
        </p>
      </SettingsPanel>

      <SettingsPanel
        title="Deleting emails"
        description="HR can always remove an email from HireSorted. The email stays in your inbox."
      >
        <Switch
          label="Let HR move emails to Trash"
          description={
            <>
              When on, deleting an email offers a second choice: remove it from{" "}
              <span className="break-all">{workspace.inbox.email}</span> too. It goes to the inbox’s Trash, where you can
              get it back for 30 days. Candidates already imported from an email always stay.
            </>
          }
          checked={settings.mailboxDelete}
          onChange={(on) => {
            setSettings({ ...settings, mailboxDelete: on });
            toast({
              message: on
                ? "Moving emails to Trash is on. HR chooses each time, and “HireSorted only” is picked first."
                : "Moving emails to Trash is off. Deleting removes emails from HireSorted only.",
            });
          }}
        />
      </SettingsPanel>

      <Dialog open={passwordOpen} onClose={() => setPasswordOpen(false)} title="Update the app password">
        {passwordOpen ? (
          <AppPasswordForm
            email={workspace.inbox.email}
            onDone={(saved) => {
              setPasswordOpen(false);
              if (saved) toast({ message: "App password updated. The connection works." });
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirmDisconnect}
        title={`Disconnect ${workspace.inbox.email}?`}
        confirmLabel="Disconnect inbox"
        danger
        onConfirm={() => {
          setConfirmDisconnect(false);
          setWorkspace({ ...workspace, inbox: { mode: "manual", email: "" } });
          toast({ message: "Inbox disconnected. The app password was deleted." });
        }}
        onCancel={() => setConfirmDisconnect(false)}
      >
        <p>CVs you already imported stay. New CVs won’t arrive, and you can’t email candidates until you connect again.</p>
      </ConfirmDialog>
    </div>
  );
}

function AppPasswordForm({ email, onDone }: { email: string; onDone: (saved: boolean) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError("Enter the new app password.");
      ref.current?.focus();
      return;
    }
    setBusy(true);
    setTimeout(() => onDone(true), 1000);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-[15px] text-muted">
        Do this if you changed the password for <span className="break-all text-ink">{email}</span>, or if CVs stopped
        arriving.
      </p>
      <PasswordField
        ref={ref}
        label="New app password"
        autoComplete="off"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError(undefined);
        }}
        error={error}
        hint="For Gmail, create an app password in your Google account settings. Your normal Gmail password won’t work here."
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={() => onDone(false)}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} busyLabel="Testing and saving…">
          Test and save
        </Button>
      </div>
    </form>
  );
}

function ConnectForm({ onConnected }: { onConnected: (email: string) => void }) {
  const [values, setValues] = useState({ email: "", password: "", server: "imap.gmail.com", port: "993" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const serverRef = useRef<HTMLInputElement>(null);
  const portRef = useRef<HTMLInputElement>(null);

  function update(key: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = {
      email: checkEmail(values.email),
      password: values.password ? undefined : "Enter the app password for this inbox.",
      server: values.server.trim() ? undefined : "Enter the inbox server, such as imap.gmail.com.",
      port: /^\d+$/.test(values.port) ? undefined : "Enter the port as a number, such as 993.",
    };
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();
    if (found.server) return serverRef.current?.focus();
    if (found.port) return portRef.current?.focus();
    setBusy(true);
    // No real inbox yet: pretend the test takes a moment and works.
    setTimeout(() => {
      setBusy(false);
      onConnected(values.email.trim());
    }, 1200);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <TextField
        ref={emailRef}
        label="Inbox email address"
        type="email"
        autoComplete="email"
        placeholder="careers@yourcompany.com"
        value={values.email}
        onChange={(e) => update("email", e.target.value)}
        error={errors.email}
      />
      <PasswordField
        ref={passwordRef}
        label="App password"
        autoComplete="off"
        value={values.password}
        onChange={(e) => update("password", e.target.value)}
        error={errors.password}
        hint="For Gmail, create an app password in your Google account settings. Your normal Gmail password won’t work here."
      />
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
        <TextField
          ref={serverRef}
          label="Server"
          value={values.server}
          onChange={(e) => update("server", e.target.value)}
          error={errors.server}
        />
        <TextField
          ref={portRef}
          label="Port"
          inputMode="numeric"
          value={values.port}
          onChange={(e) => update("port", e.target.value)}
          error={errors.port}
        />
      </div>
      <p className="flex items-start gap-2 text-sm text-muted">
        <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
        The password is stored encrypted and is never shown again. Disconnecting the inbox deletes it.
      </p>
      <Button type="submit" busy={busy} busyLabel="Testing…" className="sm:self-start">
        Test and connect
      </Button>
    </form>
  );
}
