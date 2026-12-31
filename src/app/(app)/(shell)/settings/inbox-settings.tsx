"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { APP_PASSWORD_HINT, ConnectInboxForm } from "@/components/connect-inbox-form";
import { AlertIcon, CheckIcon, MailIcon } from "@/components/icons";
import { Badge } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, PasswordField, Switch } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatDaysAgoInSentence } from "@/lib/candidates";
import { DAILY_EMAIL_LIMIT, type InboxDetails } from "@/lib/fake-data";
import { askInbox, type Failed } from "@/lib/inbox-api";
import { useClock } from "@/lib/local-day";
import { checkProblem, SENDING_FAILED } from "@/lib/mail/problems";
import { useStore } from "@/lib/store";
import { disconnectInbox } from "../inbox/actions";
import { SettingRow, SettingsPanel } from "./settings-panel";

const linkClass = "font-bold text-pen underline decoration-pen/40 underline-offset-2 hover:decoration-pen";

const pretend = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The company inbox: where CVs arrive, and where emails to candidates go from. */
export function InboxSettings() {
  const { invented, workspace, setWorkspace } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const { email, details } = workspace.inbox;
  const connected = workspace.inbox.mode === "connected";

  // Next.js keeps this page alive after you leave it. Close pop-ups then, and
  // forget a half-typed password.
  useLayoutEffect(
    () => () => {
      setPasswordOpen(false);
      setConfirmDisconnect(false);
    },
    [],
  );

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
          description="Use the inbox that receives job applications, such as careers@yourcompany.com. HireSorted only reads your mail, and saves only the emails that look like job applications."
        >
          <ConnectInboxForm
            submitLabel="Test and connect"
            onSubmit={async (form) => {
              const address = form.email.trim().toLowerCase();
              if (invented) {
                await pretend(1200);
                setWorkspace({ ...workspace, inbox: { mode: "connected", email: address } });
                toast({ message: `${address} is connected. New CVs will show in Inbox.` });
                return null;
              }
              const result = await askInbox<{ connected: true; sending: boolean }>("connect", form);
              if (!result.connected) return result;
              router.refresh();
              toast({
                message: result.sending ? `${address} is connected. Open the Inbox to load its emails.` : `${address} is connected. ${SENDING_FAILED}`,
                problem: !result.sending,
                link: { label: "Open Inbox", href: "/inbox" },
              });
              return null;
            }}
          />
        </SettingsPanel>
      </div>
    );
  }

  async function test() {
    setTesting(true);
    if (invented) {
      await pretend(1200);
      toast({ message: "The connection works. HireSorted can read and send from this inbox." });
    } else {
      const result = await askInbox<{ works: true; sending: boolean }>("test");
      toast(
        result.works
          ? result.sending
            ? { message: "The connection works for reading and sending." }
            : { message: SENDING_FAILED, problem: true }
          : { message: result.error ?? "", problem: true },
      );
      // It didn't work before and it does now, so load what was missed.
      if (result.works && details?.problem) {
        await askInbox("check", { auto: false });
        router.refresh();
      }
    }
    setTesting(false);
  }

  async function disconnect() {
    if (invented) {
      setConfirmDisconnect(false);
      setWorkspace({ ...workspace, inbox: { mode: "manual", email: "" } });
      toast({ message: "Inbox disconnected. The app password was deleted." });
      return;
    }
    setDisconnecting(true);
    let error: string | undefined;
    try {
      error = (await disconnectInbox()).error;
    } catch {
      error = "That didn’t work, so nothing changed. Try again in a minute.";
    }
    setDisconnecting(false);
    setConfirmDisconnect(false);
    toast(
      error
        ? { message: error, problem: true }
        : { message: "Inbox disconnected. The app password and the list of emails were deleted." },
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Company inbox">
        <SettingRow
          label="Connected inbox"
          value={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="break-all font-bold">{email}</span>
              {details?.problem ? (
                <span className="inline-flex items-center gap-1 text-sm text-danger">
                  <AlertIcon width={14} height={14} />
                  Not working
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm text-status-hired">
                  <CheckIcon width={14} height={14} />
                  {details && !details.lastCheckedAt ? "Connected" : "Working"}
                </span>
              )}
            </span>
          }
        />
        {details ? (
          <InboxStatus details={details} />
        ) : (
          <p className="text-[15px] text-muted">
            Checked when someone opens the Inbox, at most every 5 minutes. Last checked 3 minutes ago.
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variant="secondary" busy={testing} busyLabel="Testing…" onClick={test}>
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

      {details ? <LaterPanels email={email} details={details} /> : <InventedPanels />}

      <Dialog open={passwordOpen} onClose={() => setPasswordOpen(false)} title="Update the app password">
        {passwordOpen ? (
          <AppPasswordForm
            email={email}
            onSave={async (password) => {
              if (invented) {
                await pretend(1000);
                setPasswordOpen(false);
                toast({ message: "App password updated. The connection works." });
                return null;
              }
              const result = await askInbox<{ saved: true; sending: boolean }>("password", { password });
              if (!result.saved) return result;
              setPasswordOpen(false);
              router.refresh();
              toast({
                message: result.sending ? "App password updated. The connection works." : `App password updated. ${SENDING_FAILED}`,
                problem: !result.sending,
              });
              return null;
            }}
            onCancel={() => setPasswordOpen(false)}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirmDisconnect}
        title={`Disconnect ${email}?`}
        confirmLabel="Disconnect inbox"
        danger
        busy={disconnecting}
        onConfirm={disconnect}
        onCancel={() => setConfirmDisconnect(false)}
      >
        {details ? (
          <p>
            HireSorted deletes the app password and the emails listed in the Inbox. Your mailbox stays as it is. If you
            connect the same inbox again, its emails load again, except the ones you deleted.
          </p>
        ) : (
          <p>CVs you already imported stay. New CVs won’t arrive, and you can’t email candidates until you connect again.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}

/** When the real inbox was last checked, and what went wrong if it wasn't. */
function InboxStatus({ details }: { details: InboxDetails }) {
  const { today } = useStore();
  const clock = useClock(details.lastCheckedAt ?? today.toISOString());
  const { lastCheckedAt } = details;
  return (
    <div className="flex flex-col gap-2 text-[15px] text-muted">
      {details.problem ? <FieldError>{checkProblem(details.problem)}</FieldError> : null}
      <p>
        Checked when someone opens the Inbox, at most every 5 minutes.{" "}
        {lastCheckedAt
          ? `Last checked ${formatDaysAgoInSentence(clock.daysAgo(lastCheckedAt), clock.today)} at ${clock.time(lastCheckedAt)}.`
          : "Not checked yet."}
      </p>
      <p>
        Reads from <span className="break-all text-ink">{details.host}</span>, port 993.
      </p>
    </div>
  );
}

/** Sending and Trash aren't built yet, so they say so. */
function LaterPanels({ email, details }: { email: string; details: InboxDetails }) {
  return (
    <>
      <SettingsPanel
        title="Sending emails"
        description="Emails to candidates will go from this inbox, so replies come back to it."
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-[15px]">
          <p className="min-w-0 text-muted">
            Sends through <span className="break-all text-ink">{details.smtpHost}</span>, port {details.smtpPort}.
          </p>
          <Badge>Coming later</Badge>
        </div>
      </SettingsPanel>
      <SettingsPanel
        title="Deleting emails"
        description="HR can always remove an email from HireSorted. The email stays in your inbox."
      >
        <Switch
          label="Let HR move emails to Trash"
          description={
            <>
              <span className="mb-1.5 block">
                <Badge>Coming later</Badge>
              </span>
              When on, deleting an email can also move it to the Trash of <span className="break-all">{email}</span>.
            </>
          }
          checked={false}
          disabled
          onChange={() => {}}
        />
      </SettingsPanel>
    </>
  );
}

/** Development only: how these will look, with invented data. */
function InventedPanels() {
  const { workspace, sent, settings, setSettings } = useStore();
  const toast = useToast();
  const sentToday = sent.filter((s) => s.daysAgo === 0 && s.status !== "failed").length;
  return (
    <>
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
    </>
  );
}

function AppPasswordForm({
  email,
  onSave,
  onCancel,
}: {
  email: string;
  /** Gives back what went wrong, or null when it's saved. */
  onSave: (password: string) => Promise<Failed | null>;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!password.trim()) {
      setError("Enter the new app password.");
      ref.current?.focus();
      return;
    }
    setBusy(true);
    const failed = await onSave(password);
    setBusy(false);
    if (!failed) return;
    setError(failed.error);
    ref.current?.focus();
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-[15px] text-muted">
        Do this if you changed the password for <span className="break-all text-ink">{email}</span>, or if CVs stopped
        arriving. The old one stays if the new one doesn’t work.
      </p>
      <PasswordField
        ref={ref}
        label="New app password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError(undefined);
        }}
        error={error}
        hint={APP_PASSWORD_HINT}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" busy={busy} busyLabel="Testing and saving…">
          Test and save
        </Button>
      </div>
    </form>
  );
}
