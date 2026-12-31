"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { InboxIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError, SelectField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { checkFullName } from "@/lib/validation";
import { countries, industries, sizes } from "@/lib/workspace-options";
import { createWorkspace, type SetupErrors } from "./actions";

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

  function finish() {
    if (finishing) return;
    setFormError(undefined);
    // The server saves the workspace. Pressing twice still makes only one.
    startTransition(async () => {
      const result = await createWorkspace(company);
      if (result.fieldErrors) {
        setCompanyErrors(result.fieldErrors);
        setStep(1);
        requestAnimationFrame(() => focusFirstProblem(result.fieldErrors ?? {}));
        return;
      }
      if (result.error || !result.name) {
        setFormError(result.error ?? "We couldn’t create the workspace. Try again in a minute.");
        return;
      }
      router.push("/dashboard");
      toast({ message: `${result.name} is ready. Add a job to get started.` });
    });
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
              HireSorted will list the emails with CVs so you can import them for a job. It reads
              your mail and leaves it as it is.
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-line-soft bg-mist p-4 sm:p-5">
            <InboxIcon className="mt-0.5 shrink-0 text-muted" />
            <div className="flex flex-col gap-1">
              <p className="font-bold">Connecting an inbox comes in a later update</p>
              <p className="text-[15px] text-muted">
                Skip this step for now. You’ll be able to connect the inbox later in Settings.
              </p>
            </div>
          </div>

          <div role="alert" className="empty:hidden">
            {formError ? <FieldError>{formError}</FieldError> : null}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-line-soft pt-6 sm:flex-row sm:justify-between">
            <Button variant="quiet" onClick={() => goTo(1)} disabled={finishing}>
              Back
            </Button>
            <Button size="lg" onClick={finish} busy={finishing} busyLabel="Setting up…">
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
