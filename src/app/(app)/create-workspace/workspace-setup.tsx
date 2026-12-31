"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ConnectInboxForm } from "@/components/connect-inbox-form";
import { Button } from "@/components/ui/button";
import { FieldError, SelectField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import type { Failed } from "@/lib/inbox-api";
import type { InboxForm } from "@/lib/inbox-rules";
import { checkFullName } from "@/lib/validation";
import { countries, industries, sizes } from "@/lib/workspace-options";
import { createWorkspace, type SetupErrors, type SetupResult } from "./actions";

type Company = { fullName: string; name: string; industry: string; size: string; country: string };

/** `askName` is for people whose name we don't have, after a password reset on an unfinished sign-up. */
export function WorkspaceSetup({ firstName, askName }: { firstName: string; askName: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [company, setCompany] = useState<Company>({
    fullName: "",
    name: "",
    industry: "",
    size: "",
    country: "Pakistan",
  });
  const [companyErrors, setCompanyErrors] = useState<SetupErrors>({});
  const [formError, setFormError] = useState<string>();
  const [finishing, startTransition] = useTransition();
  const [connecting, setConnecting] = useState(false);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const industryRef = useRef<HTMLSelectElement>(null);
  const sizeRef = useRef<HTMLSelectElement>(null);

  // Next.js keeps this page alive after you leave it. Start again at step 1.
  useLayoutEffect(() => {
    return () => {
      setStep(1);
      setFormError(undefined);
    };
  }, []);

  function goTo(next: 1 | 2) {
    setStep(next);
    // Move focus to the new heading, so screen readers announce the step.
    requestAnimationFrame(() => headingRef.current?.focus());
    window.scrollTo({ top: 0 });
  }

  function updateCompany(field: keyof Company, value: string) {
    setCompany((c) => ({ ...c, [field]: value }));
    if (companyErrors[field]) setCompanyErrors((e) => ({ ...e, [field]: undefined }));
  }

  function focusFirstProblem(errors: SetupErrors) {
    if (errors.fullName) return fullNameRef.current?.focus();
    if (errors.name) return nameRef.current?.focus();
    if (errors.industry) return industryRef.current?.focus();
    if (errors.size) return sizeRef.current?.focus();
  }

  function submitCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: SetupErrors = {
      fullName: askName ? checkFullName(company.fullName) : undefined,
      name: company.name.trim() ? undefined : "Enter your company name.",
      industry: company.industry ? undefined : "Choose an industry.",
      size: company.size ? undefined : "Choose how many people work at the company.",
    };
    setCompanyErrors(next);
    if (next.fullName || next.name || next.industry || next.size) return focusFirstProblem(next);
    goTo(2);
  }

  /** Shows what went wrong, or opens the dashboard. True when the workspace is ready. */
  function handle(result: SetupResult): boolean {
    if (result.fieldErrors) {
      setCompanyErrors(result.fieldErrors);
      setStep(1);
      requestAnimationFrame(() => focusFirstProblem(result.fieldErrors ?? {}));
      return false;
    }
    if (result.error || !result.name) {
      setFormError(result.error ?? "We couldn’t create the workspace. Try again in a minute.");
      return false;
    }
    const { name, connected } = result;
    // With an inbox, the emails are the first thing to see.
    router.push(connected && connected !== "not saved" ? "/inbox" : "/dashboard");
    toast(
      connected === "not saved"
        ? {
            message: `${name} is ready, but the inbox wasn’t saved. Connect it in Settings.`,
            problem: true,
            link: { label: "Open Settings", href: "/settings?section=email" },
          }
        : {
            message:
              connected === "yes"
                ? `${name} is ready and the inbox is connected.`
                : connected === "reading only"
                  ? `${name} is ready. The inbox can be read, but signing in to send didn’t work. You can fix that later in Settings.`
                  : `${name} is ready. Add a job to get started.`,
          },
    );
    return true;
  }

  function skip() {
    if (finishing || connecting) return;
    setFormError(undefined);
    // The server saves the workspace. Pressing twice still makes only one.
    startTransition(async () => {
      handle(await createWorkspace(company));
    });
  }

  async function connect(form: InboxForm): Promise<Failed | null> {
    setFormError(undefined);
    setConnecting(true);
    try {
      const result = await createWorkspace(company, form);
      if (result.inbox) return result.inbox;
      return handle(result) ? null : {};
    } catch {
      return { error: "That didn’t work. Check your internet connection and try again." };
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="flex w-full max-w-[600px] flex-col gap-6 rounded-2xl border border-line bg-paper px-5 py-7 sm:p-10">
      <Steps step={step} />

      {step === 1 ? (
        <form noValidate onSubmit={submitCompany} className="flex flex-col gap-6">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-tight outline-none">
              Set up your workspace
            </h1>
            <p className="mt-2 text-muted">
              {firstName ? `Welcome, ${firstName}. ` : "Welcome. "}Tell us about the company you hire
              for. You can change this later in Settings.
            </p>
          </div>

          {askName ? (
            <TextField
              ref={fullNameRef}
              label="Your full name"
              name="name"
              autoComplete="name"
              hint="Candidates see it at the end of emails."
              value={company.fullName}
              onChange={(e) => updateCompany("fullName", e.target.value)}
              error={companyErrors.fullName}
            />
          ) : null}
          <TextField
            ref={nameRef}
            label="Company name"
            name="company"
            autoComplete="organization"
            placeholder="For example, Chenab Logistics"
            value={company.name}
            onChange={(e) => updateCompany("name", e.target.value)}
            error={companyErrors.name}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              ref={industryRef}
              strongLabel
              label="Industry"
              value={company.industry}
              onChange={(e) => updateCompany("industry", e.target.value)}
              error={companyErrors.industry}
            >
              <option value="" disabled>
                Choose an industry
              </option>
              {industries.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </SelectField>
            <SelectField
              ref={sizeRef}
              strongLabel
              label="Company size"
              value={company.size}
              onChange={(e) => updateCompany("size", e.target.value)}
              error={companyErrors.size}
            >
              <option value="" disabled>
                Number of people
              </option>
              {sizes.map((v) => (
                <option key={v} value={v}>
                  {v} people
                </option>
              ))}
            </SelectField>
          </div>
          <SelectField
            strongLabel
            label="Country"
            value={company.country}
            onChange={(e) => updateCompany("country", e.target.value)}
            error={companyErrors.country}
          >
            {countries.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </SelectField>

          <Button type="submit" size="lg" className="sm:self-end">
            Continue
          </Button>
        </form>
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-tight outline-none">
              Connect the inbox where CVs arrive
            </h1>
            <p className="mt-2 text-muted">
              HireSorted finds the job applications in it and lists them for you. It only reads your
              mail. Nothing in the mailbox is changed.
            </p>
          </div>

          <ConnectInboxForm
            submitLabel="Test and connect"
            onSubmit={connect}
            disabled={finishing}
            other={
              <Button variant="quiet" onClick={() => goTo(1)} disabled={finishing || connecting}>
                Back
              </Button>
            }
          />

          <div role="alert" className="empty:hidden">
            {formError ? <FieldError>{formError}</FieldError> : null}
          </div>

          <div className="flex flex-col gap-3 border-t border-line-soft pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[15px] text-muted">You can also connect it later in Settings.</p>
            <Button variant="secondary" onClick={skip} busy={finishing} busyLabel="Setting up…" disabled={connecting}>
              Skip for now
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Steps({ step }: { step: 1 | 2 }) {
  const labels = ["Company details", "Connect email"];
  return (
    <div>
      <p className="text-sm text-muted">
        Step {step} of 2<span className="sr-only">: {labels[step - 1]}</span>
      </p>
      <ol className="mt-2 grid grid-cols-2 gap-2" aria-hidden="true">
        {labels.map((label, i) => (
          <li key={label} className="flex flex-col gap-1.5">
            <span
              className={`h-1.5 rounded-full transition-colors duration-300 ${i < step ? "bg-pen" : "bg-line"}`}
            />
            <span className={`text-sm ${i + 1 === step ? "font-bold text-ink" : "text-muted"}`}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
