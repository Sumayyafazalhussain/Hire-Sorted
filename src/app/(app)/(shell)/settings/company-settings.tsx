"use client";

import { useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/bits";
import { SelectField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { initialsOf } from "@/lib/people";
import { useStore } from "@/lib/store";
import { countries, industries, sizes } from "@/lib/workspace-options";
import { SaveBar, SettingsPanel } from "./settings-panel";

type Company = { name: string; industry: string; size: string; country: string };

export function CompanySettings() {
  const { workspace, setWorkspace, user } = useStore();
  const toast = useToast();
  const saved: Company = {
    name: workspace.name,
    industry: workspace.industry,
    size: workspace.size,
    country: workspace.country,
  };
  const [form, setForm] = useState<Company>(saved);
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dirty = (Object.keys(saved) as (keyof Company)[]).some((k) => form[k].trim() !== saved[k]);

  function update(key: keyof Company, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === "name") setNameError(undefined);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setNameError("Enter your company name. Candidates see it in emails.");
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setWorkspace({ ...workspace, ...form, name: form.name.trim() });
      setForm((f) => ({ ...f, name: f.name.trim() }));
      toast({ message: "Company details saved." });
    }, 500);
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel title="Company details" description="The company name goes into emails to candidates.">
        <form noValidate onSubmit={save} className="flex flex-col gap-5">
          <TextField
            ref={nameRef}
            label="Company name"
            autoComplete="organization"
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            error={nameError}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField label="Industry" value={form.industry} onChange={(e) => update("industry", e.target.value)}>
              {industries.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </SelectField>
            <SelectField label="People at the company" value={form.size} onChange={(e) => update("size", e.target.value)}>
              {sizes.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </SelectField>
            <SelectField label="Country" value={form.country} onChange={(e) => update("country", e.target.value)}>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
          <SaveBar
            dirty={dirty}
            busy={busy}
            onDiscard={() => {
              setForm(saved);
              setNameError(undefined);
            }}
          />
        </form>
      </SettingsPanel>

      <SettingsPanel title="Team" description="Only you can sign in to this workspace for now. Inviting colleagues comes in a later version.">
        <div className="flex items-center gap-3 rounded-xl bg-mist p-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-paper text-sm font-bold"
          >
            {initialsOf(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{user.name}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
          <Badge>Owner</Badge>
        </div>
      </SettingsPanel>
    </div>
  );
}
