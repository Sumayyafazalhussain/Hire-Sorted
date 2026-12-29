"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckIcon, InboxIcon, LockIcon, UploadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError, PasswordField, SelectField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { currentUser } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { checkEmail } from "@/lib/validation";

const industries = [
  "Logistics and transport",
  "Software and IT",
  "Retail and e-commerce",
  "Manufacturing",
  "Textiles",
  "Healthcare",
  "Education",
  "Banking and finance",
  "Food and hospitality",
  "Other",
];
const sizes = ["1–10", "11–50", "51–200", "201–500", "More than 500"];
const countries = ["Pakistan", "United Arab Emirates", "Saudi Arabia", "Qatar", "United Kingdom", "Other"];

type Company = { name: string; industry: string; size: string; country: string };
type CompanyErrors = Partial<Record<keyof Company, string>>;

type InboxMode = "connect" | "manual";
type Connection = { email: string; password: string; server: string; port: string };
type ConnectionErrors = Partial<Record<keyof Connection, string>>;

export function WorkspaceSetup() {
  const router = useRouter();
  const toast = useToast();
  const { setWorkspace } = useStore();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inboxGroup = useId();

  const [step, setStep] = useState<1 | 2>(1);
  const [company, setCompany] = useState<Company>({ name: "", industry: "", size: "", country: "Pakistan" });
  const [companyErrors, setCompanyErrors] = useState<CompanyErrors>({});

  const [mode, setMode] = useState<InboxMode>("connect");
  const [connection, setConnection] = useState<Connection>({
    email: "",
    password: "",
    server: "imap.gmail.com",
    port: "993",
  });
  const [connectionErrors, setConnectionErrors] = useState<ConnectionErrors>({});
  const [testing, setTesting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [modeError, setModeError] = useState<string>();

  const nameRef = useRef<HTMLInputElement>(null);
  const industryRef = useRef<HTMLSelectElement>(null);
  const sizeRef = useRef<HTMLSelectElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Never keep the
  // inbox password around, and start again at step 1.
  useLayoutEffect(() => {
    return () => {
      setConnection((c) => ({ ...c, password: "" }));
      setStep(1);
      setTesting(false);
      setConnected(false);
      setFinishing(false);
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

  function updateConnection(field: keyof Connection, value: string) {
    setConnection((c) => ({ ...c, [field]: value }));
    setConnected(false);
    if (connectionErrors[field]) setConnectionErrors((e) => ({ ...e, [field]: undefined }));
  }

  function submitCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: CompanyErrors = {
      name: company.name.trim() ? undefined : "Enter your company name.",
      industry: company.industry ? undefined : "Choose an industry.",
      size: company.size ? undefined : "Choose how many people work at the company.",
    };
    setCompanyErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.industry) return industryRef.current?.focus();
    if (next.size) return sizeRef.current?.focus();
    goTo(2);
  }

  function testConnection() {
    const next: ConnectionErrors = {
      email: checkEmail(connection.email),
      password: connection.password ? undefined : "Enter the app password for this inbox.",
      server: connection.server.trim() ? undefined : "Enter the inbox server, such as imap.gmail.com.",
      port: /^\d+$/.test(connection.port) ? undefined : "Enter the port as a number, such as 993.",
    };
    setConnectionErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();
    if (next.server || next.port) return;
    setTesting(true);
    // No real inbox yet: pretend the test takes a moment and works.
    setTimeout(() => {
      setTesting(false);
      setConnected(true);
    }, 1200);
  }

  function finish() {
    if (mode === "connect" && !connected) {
      setModeError("Test the connection first, or choose to upload CVs yourself for now.");
      return;
    }
    setModeError(undefined);
    setFinishing(true);
    setWorkspace({
      name: company.name.trim(),
      industry: company.industry,
      size: company.size,
      country: company.country,
      inbox:
        mode === "connect"
          ? { mode: "connected", email: connection.email.trim() }
          : { mode: "manual", email: "" },
    });
    setConnection((c) => ({ ...c, password: "" }));
    setTimeout(() => {
      router.push("/dashboard");
      toast({ message: `${company.name.trim()} is ready. Add a job to get started.` });
    }, 400);
  }

  return (
    <div className="flex w-full max-w-[600px] flex-col gap-6 border-line bg-paper px-5 py-7 sm:rounded-2xl sm:border sm:p-10">
      <Steps step={step} />

      {step === 1 ? (
        <form noValidate onSubmit={submitCompany} className="flex flex-col gap-6">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-tight outline-none">
              Set up your workspace
            </h1>
            <p className="mt-2 text-muted">
              Welcome, {currentUser.name.split(" ")[0]}. Tell us about the company you hire for. You
              can change this later in Settings.
            </p>
          </div>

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
              HireSorted lists the emails with CVs so you can import them for a job. It only reads
              your mail. It never deletes, moves or marks anything.
            </p>
          </div>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">How CVs get into HireSorted</legend>
            <Choice
              name={inboxGroup}
              checked={mode === "connect"}
              onSelect={() => {
                setMode("connect");
                setModeError(undefined);
              }}
              icon={<InboxIcon />}
              title="Connect an inbox"
              text="Gmail or company email."
            />
            <Choice
              name={inboxGroup}
              checked={mode === "manual"}
              onSelect={() => {
                setMode("manual");
                setModeError(undefined);
              }}
              icon={<UploadIcon />}
              title="I’ll upload CVs manually for now"
              text="Connect an inbox later in Settings."
            />
          </fieldset>

          {mode === "connect" ? (
            <div className="flex flex-col gap-5 rounded-xl border border-line-soft bg-mist p-4 sm:p-5">
              <TextField
                ref={emailRef}
                label="Inbox email address"
                type="email"
                autoComplete="email"
                placeholder="careers@yourcompany.com"
                value={connection.email}
                onChange={(e) => updateConnection("email", e.target.value)}
                error={connectionErrors.email}
              />
              <PasswordField
                ref={passwordRef}
                label="App password"
                autoComplete="off"
                value={connection.password}
                onChange={(e) => updateConnection("password", e.target.value)}
                error={connectionErrors.password}
                hint="For Gmail, create an app password in your Google account settings. Your normal Gmail password won’t work here."
              />
              <div className="grid grid-cols-[1fr_6.5rem] gap-3">
                <TextField
                  label="Server"
                  value={connection.server}
                  onChange={(e) => updateConnection("server", e.target.value)}
                  error={connectionErrors.server}
                />
                <TextField
                  label="Port"
                  inputMode="numeric"
                  value={connection.port}
                  onChange={(e) => updateConnection("port", e.target.value)}
                  error={connectionErrors.port}
                />
              </div>
              <p className="flex items-start gap-2 text-sm text-muted">
                <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
                The password is stored encrypted and is never shown again. Disconnecting the inbox
                deletes it.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button
                  variant="secondary"
                  onClick={testConnection}
                  busy={testing}
                  busyLabel="Testing…"
                  disabled={connected}
                >
                  {connected ? "Connected" : "Test and connect"}
                </Button>
                <p role="status" className="text-[15px] empty:hidden">
                  {connected ? (
                    <span className="flex items-center gap-1.5 text-status-hired">
                      <CheckIcon width={18} height={18} />
                      Connected to {connection.email.trim()}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          ) : null}

          {modeError ? <FieldError>{modeError}</FieldError> : null}

          <div className="flex flex-col-reverse gap-3 border-t border-line-soft pt-6 sm:flex-row sm:justify-between">
            <Button variant="quiet" onClick={() => goTo(1)}>
              Back
            </Button>
            <Button size="lg" onClick={finish} busy={finishing} busyLabel="Setting up…">
              Go to dashboard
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

function Choice({
  name,
  checked,
  onSelect,
  icon,
  title,
  text,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  const id = useId();
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pen ${
        checked ? "border-pen bg-pen-tint/60" : "border-line hover:border-pencil hover:bg-mist"
      }`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        aria-describedby={id}
        className="sr-only"
      />
      <span className={`mt-0.5 shrink-0 ${checked ? "text-pen" : "text-muted"}`}>{icon}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-bold">{title}</span>
        <span id={id} className="text-sm text-muted">
          {text}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`ml-auto mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
          checked ? "border-pen" : "border-line-strong"
        }`}
      >
        {checked ? <span className="size-2.5 rounded-full bg-pen" /> : null}
      </span>
    </label>
  );
}
