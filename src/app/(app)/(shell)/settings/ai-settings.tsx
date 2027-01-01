"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { AlertIcon, CheckIcon, LockIcon, PencilIcon } from "@/components/icons";
import { useReading } from "@/components/reading";
import { Button, linkClass } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, PasswordField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import {
  aiProviders,
  checkAiKey,
  guessProvider,
  keyStart,
  maskedKey,
  prefixList,
  providerById,
  type AiProviderId,
} from "@/lib/ai-providers";
import { holdText } from "@/lib/ai/readings";
import { scoreHoldText } from "@/lib/ai/scores";
import { formatDaysAgoInSentence } from "@/lib/candidates";
import type { AiSetting } from "@/lib/fake-data";
import { askAi } from "@/lib/inbox-api";
import { useStore } from "@/lib/store";
import { SettingRow, SettingsPanel } from "./settings-panel";

const pretend = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The workspace's own AI key: which company it is from, and testing, replacing or removing it. */
export function AiSettings() {
  const { settings, setSettings, invented, isAdmin, today } = useStore();
  const { hold: liveHold, progress, scoring, scoreHold: liveScoreHold, tryNow } = useReading();
  const router = useRouter();
  const toast = useToast();
  const [changeOpen, setChangeOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string>();
  // Two clicks in the same instant both come before `testing` is set.
  const sent = useRef(false);
  const ai = settings.ai;

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setChangeOpen(false);
      setConfirmRemove(false);
      setProblem(undefined);
    },
    [],
  );

  /** A real key is already saved on the server by now, so the page only loads what may be shown of it. */
  function saved(next: AiSetting) {
    setProblem(undefined);
    if (invented) setSettings({ ...settings, ai: next });
    else router.refresh();
  }

  async function test() {
    if (sent.current || !ai) return;
    sent.current = true;
    setTesting(true);
    setProblem(undefined);
    const result: { works?: boolean; error?: string } = invented ? await pretend(1200).then(() => ({ works: true })) : await askAi<{ works: boolean }>("test");
    sent.current = false;
    setTesting(false);
    if (!result.works) setProblem(result.error ?? "The key couldn’t be tested. Try again.");
    else toast({ message: `The key works. ${providerById(ai.provider).company} accepted it.` });
    if (invented) return;
    router.refresh();
    if (result.works) tryNow();
  }

  async function remove() {
    if (sent.current) return;
    sent.current = true;
    setRemoving(true);
    setProblem(undefined);
    const result: { removed?: boolean; error?: string } = invented ? { removed: true } : await askAi<{ removed: boolean }>("remove");
    sent.current = false;
    setRemoving(false);
    if (!result.removed) return setProblem(result.error ?? "The key couldn’t be removed. Try again.");
    setConfirmRemove(false);
    if (invented) setSettings({ ...settings, ai: null });
    else router.refresh();
    toast({ message: "AI key removed." });
  }

  if (!ai) {
    return (
      <div className="flex flex-col gap-5">
        <div role="note" className="flex gap-3 rounded-2xl border border-line bg-paper p-4 text-[15px] md:p-5">
          <PencilIcon className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <p>
            {invented
              ? "No AI key is added, so HireSorted can’t read or score CVs, or draft emails and job descriptions. Add a key from one of the companies below."
              : isAdmin
                ? "No AI key is added, so CVs aren’t read or scored yet, and job descriptions can’t be drafted. You can already import CVs. They’re read and scored as soon as you save a key."
                : "No AI key is added, so CVs aren’t read or scored yet. Only an admin of your workspace can add one."}
          </p>
        </div>
        {isAdmin ? (
          <SettingsPanel
            title="Add an AI key"
            description="HireSorted uses your company’s own key, so you choose the AI and pay that company directly."
          >
            <AiKeyForm
              onSaved={(next) => {
                saved(next);
                toast({
                  message: `${providerById(next.provider).short} key saved. HireSorted ${invented ? "can read and score CVs" : "reads and scores your CVs now"}.`,
                });
              }}
            />
          </SettingsPanel>
        ) : null}
        <AiNotes />
      </div>
    );
  }

  const provider = providerById(ai.provider);
  // While CVs are being read, the page knows it sooner than the last reload.
  const readHold = progress ? (liveHold?.reason ?? null) : (ai.hold ?? null);
  const scoreHold = scoring.length ? (liveScoreHold?.reason ?? null) : (ai.scoreHold ?? null);
  const hold = readHold ?? scoreHold;
  const stopped = hold === "key" || hold === "access" || hold === "credit";

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel
        title="Your AI key"
        description={invented ? "Reads and scores CVs, and drafts emails and job descriptions." : "Reads CVs, scores people for your jobs and drafts job descriptions. Drafting emails with AI is coming later."}
      >
        <SettingRow
          label="Company"
          value={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold">{provider.label}</span>
              {hold ? (
                <span className={`inline-flex items-center gap-1 text-sm ${stopped ? "text-danger" : "text-muted"}`}>
                  <AlertIcon width={14} height={14} />
                  {stopped ? "Not working" : "Waiting"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm text-status-hired">
                  <CheckIcon width={14} height={14} />
                  Working
                </span>
              )}
            </span>
          }
        />
        <SettingRow
          label="API key"
          value={
            <span className="flex flex-col">
              <span className="break-all tabular-nums">{maskedKey(ai.keyStart, ai.keyEnd)}</span>
              <span className="text-sm text-muted">Added {formatDaysAgoInSentence(ai.addedDaysAgo, today)}</span>
            </span>
          }
        />
        {hold ? <p className={`text-[15px] ${stopped ? "text-danger" : "text-muted"}`}>{readHold ? holdText(readHold, ai.provider, isAdmin) : scoreHoldText(hold, ai.provider, isAdmin)}</p> : null}
        {isAdmin ? (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button variant="secondary" busy={testing} busyLabel="Testing…" onClick={() => void test()}>
                Test key
              </Button>
              <Button variant="secondary" onClick={() => setChangeOpen(true)}>
                Change company or key
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setProblem(undefined);
                  setConfirmRemove(true);
                }}
              >
                Remove key
              </Button>
            </div>
            <div role="alert" className="empty:hidden">
              {problem && !confirmRemove ? <FieldError>{problem}</FieldError> : null}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Only an admin of your workspace can change the key.</p>
        )}
      </SettingsPanel>

      <AiNotes />

      <Dialog
        open={changeOpen}
        onClose={() => setChangeOpen(false)}
        title="Change the AI key"
        description="The new key replaces the old one as soon as it works."
      >
        {changeOpen ? (
          <AiKeyForm
            initial={ai.provider}
            onCancel={() => setChangeOpen(false)}
            onSaved={(next) => {
              setChangeOpen(false);
              saved(next);
              const changed = next.provider !== ai.provider;
              toast({
                message: changed
                  ? `${providerById(next.provider).short} key saved. New CVs are read with ${providerById(next.provider).short}.`
                  : "New key saved.",
              });
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirmRemove}
        title={`Remove the ${provider.short} key?`}
        confirmLabel="Remove key"
        danger
        busy={removing}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmRemove(false)}
      >
        <p>
          {invented
            ? "HireSorted won’t be able to read, score or import new CVs, or draft with AI, until you add a key again. Scores you already have stay."
            : "New CVs aren’t read or scored until you add a key again. You can still import them. Everything already read and every score stays."}
        </p>
        <p>
          The key is deleted from HireSorted. It still works at {provider.company} until you delete it there too.
        </p>
        <div role="alert" className="empty:hidden">
          {problem ? <FieldError>{problem}</FieldError> : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}

/** What HR should know before choosing, shown with or without a key. */
function AiNotes() {
  const { invented } = useStore();
  return (
    <SettingsPanel title="How your key is used">
      <ul className="flex flex-col gap-3 text-[15px] leading-relaxed">
        <li>
          <span className="font-bold">You pay the AI company directly.</span>{" "}
          <span className="text-ink-soft">
            {invented
              ? "They charge your account for each CV read and each draft."
              : "They charge your account for each CV that’s read, each person who’s scored for a job and each job draft. Each CV is read once, and each person is scored once for a job."}{" "}
            You can set a monthly spending limit in their settings.
          </span>
        </li>
        <li>
          <span className="font-bold">CVs are sent to that company to be read.</span>{" "}
          <span className="text-ink-soft">
            For reading, only the CV is sent, without the email it came with. For scoring, the job’s title and requirements
            go with it. ID card numbers and dates of birth are taken out first, and for scoring the name, email address and
            phone number too. In scans and photos that isn’t possible. Check the company’s terms for how they handle and
            keep data.
          </span>
        </li>
        <li>
          <span className="font-bold">{invented ? "Changing company keeps your scores." : "Changing company keeps what’s already done."}</span>{" "}
          <span className="text-ink-soft">
            {invented
              ? "Only CVs imported after the change are read by the new one, so scores can differ a little between them."
              : "Only CVs that aren’t read yet and people who aren’t scored yet go to the new one, so scores can differ a little between them."}
          </span>
        </li>
      </ul>
    </SettingsPanel>
  );
}

function AiKeyForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: AiProviderId;
  onSaved: (setting: AiSetting) => void;
  onCancel?: () => void;
}) {
  const { invented } = useStore();
  const id = useId();
  const [providerId, setProviderId] = useState<AiProviderId | null>(initial ?? null);
  // True while the company was picked from the key itself rather than by HR.
  const [autoPicked, setAutoPicked] = useState(false);
  const [key, setKey] = useState("");
  const [providerError, setProviderError] = useState<string>();
  const [keyError, setKeyError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Two clicks in the same instant both come before `busy` is set.
  const sent = useRef(false);
  const keyRef = useRef<HTMLInputElement>(null);
  const firstRadioRef = useRef<HTMLInputElement>(null);
  const chosen = providerId ? providerById(providerId) : undefined;

  // A half-typed key doesn't stay in the page after you leave it.
  useLayoutEffect(
    () => () => {
      setKey("");
      setKeyError(undefined);
    },
    [],
  );

  /** Says what's wrong, or null when the key works. A real one is saved by then. */
  async function testAndSave(provider: AiProviderId, trimmed: string): Promise<string | null> {
    if (!invented) {
      const result = await askAi<{ saved: boolean }>("key", { provider, key: trimmed });
      return result.saved ? null : (result.error ?? "The key couldn’t be saved. Try again.");
    }
    // A key ending in 0000 stands in for one the company turns down.
    await pretend(1200);
    if (!trimmed.endsWith("0000")) return null;
    return `${providerById(provider).company} didn’t accept this key. It may have been deleted, or the account may have no credit left. Create a new key and try again.`;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sent.current) return;
    if (!providerId) {
      setProviderError("Choose the company your key is from.");
      firstRadioRef.current?.focus();
      return;
    }
    const problem = checkAiKey(providerId, key);
    if (problem) {
      setKeyError(problem);
      keyRef.current?.focus();
      return;
    }
    const trimmed = key.trim();
    sent.current = true;
    setBusy(true);
    const refused = await testAndSave(providerId, trimmed);
    sent.current = false;
    setBusy(false);
    if (refused) {
      setKeyError(refused);
      keyRef.current?.focus();
      return;
    }
    // Only how it starts and its last 4 characters are kept. The full key never stays in the browser.
    const provider = providerById(providerId);
    setKey("");
    onSaved({
      provider: providerId,
      keyStart: keyStart(provider, trimmed) ?? provider.prefixes[0],
      keyEnd: trimmed.slice(-4),
      addedDaysAgo: 0,
    });
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      {/* Three across when there is room, one under another in a narrow window. */}
      <fieldset aria-describedby={providerError ? `${id}-provider-error` : undefined} className="@container">
        <legend className="mb-2 font-bold">Company</legend>
        <div className="grid gap-2 @xl:grid-cols-3">
          {aiProviders.map((p, i) => (
            <label
              key={p.id}
              className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border bg-paper px-3.5 py-3 transition-colors hover:border-pencil has-checked:border-pen has-checked:bg-pen-tint/50 ${
                providerError ? "border-danger" : "border-line-strong"
              }`}
            >
              <input
                ref={i === 0 ? firstRadioRef : undefined}
                type="radio"
                name={`${id}-provider`}
                value={p.id}
                checked={providerId === p.id}
                onChange={() => {
                  setProviderId(p.id);
                  setAutoPicked(false);
                  setProviderError(undefined);
                  setKeyError(undefined);
                }}
                className="size-[18px] shrink-0 cursor-pointer"
              />
              <span className="flex min-w-0 flex-col">
                <span className="font-bold leading-snug">{p.label}</span>
                <span className="text-sm text-muted">Keys start with {prefixList(p)}</span>
              </span>
            </label>
          ))}
        </div>
        {providerError ? (
          <div className="mt-2">
            <FieldError id={`${id}-provider-error`}>{providerError}</FieldError>
          </div>
        ) : null}
      </fieldset>

      {providerId === "google" ? (
        <p role="note" className="flex items-start gap-2 rounded-xl bg-[#fdf3e2] p-3 text-[15px] text-[#7a4a05]">
          <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
          Google’s free plan isn’t meant for personal data, and Google may use what’s sent with it. Turn on billing in
          Google AI Studio before you read real CVs.
        </p>
      ) : null}

      <PasswordField
        ref={keyRef}
        label="API key"
        autoComplete="off"
        spellCheck={false}
        placeholder={chosen ? `${chosen.prefixes[0]}…` : undefined}
        value={key}
        onChange={(e) => {
          const value = e.target.value;
          setKey(value);
          setKeyError(undefined);
          // A key typed or pasted before choosing the company picks it for you.
          // While the key is still being typed, the pick follows it: "sk-" looks
          // like OpenAI until "sk-ant-" shows it is Claude.
          if (!providerId || autoPicked) {
            const guess = guessProvider(value.trim());
            if (guess) {
              setProviderId(guess.id);
              setAutoPicked(true);
              setProviderError(undefined);
            } else if (autoPicked) {
              setProviderId(null);
              setAutoPicked(false);
            }
          }
        }}
        error={keyError}
        hint={
          chosen ? (
            <>
              {chosen.howTo}{" "}
              <a href={chosen.keyPage.href} target="_blank" rel="noreferrer" className={linkClass}>
                Open {chosen.keyPage.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </>
          ) : (
            "Choose the company above to see where to find your key, or paste the key and we’ll work it out."
          )
        }
      />

      <p className="flex items-start gap-2 text-sm text-muted">
        <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
        The key is stored encrypted and is never shown again: HireSorted shows only its last 4 characters. Removing it
        deletes it.
      </p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" busy={busy} busyLabel="Testing the key…" className={onCancel ? "" : "sm:mr-auto"}>
          Test and save
        </Button>
      </div>
    </form>
  );
}
