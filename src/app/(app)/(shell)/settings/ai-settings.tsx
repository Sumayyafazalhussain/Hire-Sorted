"use client";

import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { CheckIcon, LockIcon, PencilIcon } from "@/components/icons";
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
import { formatDaysAgoInSentence } from "@/lib/candidates";
import { TODAY, type AiSetting } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { SettingRow, SettingsPanel } from "./settings-panel";

/** The workspace's own AI key: which company it is from, and replacing or removing it. */
export function AiSettings() {
  const { settings, setSettings } = useStore();
  const toast = useToast();
  const [changeOpen, setChangeOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [testing, setTesting] = useState(false);
  const ai = settings.ai;

  // Next.js keeps this page alive after you leave it. Close pop-ups then.
  useLayoutEffect(
    () => () => {
      setChangeOpen(false);
      setConfirmRemove(false);
    },
    [],
  );

  function save(next: AiSetting) {
    setSettings({ ...settings, ai: next });
  }

  if (!ai) {
    return (
      <div className="flex flex-col gap-5">
        <div role="note" className="flex gap-3 rounded-2xl border border-line bg-paper p-4 text-[15px] md:p-5">
          <PencilIcon className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <p>
            No AI key is added, so HireSorted can’t read or score CVs, or draft emails and job descriptions. Add a key
            from one of the companies below.
          </p>
        </div>
        <SettingsPanel
          title="Add an AI key"
          description="HireSorted uses your company’s own key, so you choose the AI and pay that company directly."
        >
          <AiKeyForm
            onSaved={(next) => {
              save(next);
              toast({ message: `${providerById(next.provider).short} key saved. HireSorted can read and score CVs.` });
            }}
          />
        </SettingsPanel>
        <AiNotes />
      </div>
    );
  }

  const provider = providerById(ai.provider);

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Your AI key" description="Reads and scores CVs, and drafts emails and job descriptions.">
        <SettingRow
          label="Company"
          value={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold">{provider.label}</span>
              <span className="inline-flex items-center gap-1 text-sm text-status-hired">
                <CheckIcon width={14} height={14} />
                Working
              </span>
            </span>
          }
        />
        <SettingRow
          label="API key"
          value={
            <span className="flex flex-col">
              <span className="break-all tabular-nums">{maskedKey(ai.keyStart, ai.keyEnd)}</span>
              <span className="text-sm text-muted">Added {formatDaysAgoInSentence(ai.addedDaysAgo, TODAY)}</span>
            </span>
          }
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="secondary"
            busy={testing}
            busyLabel="Testing…"
            onClick={() => {
              setTesting(true);
              setTimeout(() => {
                setTesting(false);
                toast({ message: `The key works. ${provider.company} accepted it.` });
              }, 1200);
            }}
          >
            Test key
          </Button>
          <Button variant="secondary" onClick={() => setChangeOpen(true)}>
            Change company or key
          </Button>
          <Button variant="danger" onClick={() => setConfirmRemove(true)}>
            Remove key
          </Button>
        </div>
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
              save(next);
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
        onConfirm={() => {
          setConfirmRemove(false);
          setSettings({ ...settings, ai: null });
          toast({ message: "AI key removed." });
        }}
        onCancel={() => setConfirmRemove(false)}
      >
        <p>
          HireSorted won’t be able to read, score or import new CVs, or draft with AI, until you add a key again. Scores
          you already have stay.
        </p>
        <p>
          The key is deleted from HireSorted. It still works at {provider.company} until you delete it there too.
        </p>
      </ConfirmDialog>
    </div>
  );
}

/** What HR should know before choosing, shown with or without a key. */
function AiNotes() {
  return (
    <SettingsPanel title="How your key is used">
      <ul className="flex flex-col gap-3 text-[15px] leading-relaxed">
        <li>
          <span className="font-bold">You pay the AI company directly.</span>{" "}
          <span className="text-ink-soft">
            They charge your account for each CV read and each draft. You can set a monthly spending limit in their
            settings.
          </span>
        </li>
        <li>
          <span className="font-bold">CVs are sent to that company to be read.</span>{" "}
          <span className="text-ink-soft">Check their terms for how they handle and keep data.</span>
        </li>
        <li>
          <span className="font-bold">Changing company keeps your scores.</span>{" "}
          <span className="text-ink-soft">
            Only CVs imported after the change are read by the new one, so scores can differ a little between them.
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
  const id = useId();
  const [providerId, setProviderId] = useState<AiProviderId | null>(initial ?? null);
  // True while the company was picked from the key itself rather than by HR.
  const [autoPicked, setAutoPicked] = useState(false);
  const [key, setKey] = useState("");
  const [providerError, setProviderError] = useState<string>();
  const [keyError, setKeyError] = useState<string>();
  const [busy, setBusy] = useState(false);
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

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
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
    setBusy(true);
    // No real AI yet: pretend the test takes a moment. A key ending in 0000
    // stands in for one the company turns down.
    setTimeout(() => {
      setBusy(false);
      if (trimmed.endsWith("0000")) {
        setKeyError(
          `${providerById(providerId).company} didn’t accept this key. It may have been deleted, or the account may have no credit left. Create a new key and try again.`,
        );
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
    }, 1200);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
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
