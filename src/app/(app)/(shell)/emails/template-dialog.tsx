"use client";

import { useRef, useState, type FormEvent } from "react";
import { Segmented } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField, TextArea, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { fillIn, placeholderError, templateKindLabels, valuesFor } from "@/lib/emails";
import type { EmailTemplate, TemplateKind } from "@/lib/fake-data";
import { useStore } from "@/lib/store";
import { EmailPreview, PlaceholderButtons, insertAtCursor } from "./email-parts";

type Form = { name: string; kind: TemplateKind; subject: string; body: string };
type Errors = Partial<Record<keyof Form | "placeholders", string>>;

/** Create a template, or edit one. `template` is null for a new one. */
export function TemplateDialog({
  open,
  template,
  onClose,
}: {
  open: boolean;
  template: EmailTemplate | null;
  onClose: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={requestClose}
      wide
      title={template ? `Edit “${template.name}”` : "New template"}
      description="Words in curly brackets, such as {first_name}, are filled in for each candidate when you send."
    >
      {open ? (
        <TemplateForm
          key={template?.id ?? "new"}
          template={template}
          onDirty={setDirty}
          onCancel={requestClose}
          onSaved={() => {
            setDirty(false);
            onClose();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard your changes?"
        confirmLabel="Discard changes"
        danger
        onConfirm={() => {
          setConfirmDiscard(false);
          setDirty(false);
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      >
        <p>The template stays as it was.</p>
      </ConfirmDialog>
    </Dialog>
  );
}

function TemplateForm({
  template,
  onDirty,
  onCancel,
  onSaved,
}: {
  template: EmailTemplate | null;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { saveTemplate, workspace, user, applications, jobs } = useStore();
  const toast = useToast();
  const [form, setForm] = useState<Form>({
    name: template?.name ?? "",
    kind: template?.kind ?? "other",
    subject: template?.subject ?? "",
    body: template?.body ?? "Dear {first_name},\n\n\n\nKind regards,\n{your_name}\n{company}",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [view, setView] = useState<"write" | "preview">("write");
  const nameRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastField = useRef<"subject" | "body">("body");

  // An example candidate, so the preview reads like a real email.
  const example = applications[0];
  const exampleJob = jobs.find((j) => j.id === example?.jobId);
  const values = valuesFor(example ?? { name: "Hira Baig" }, exampleJob, workspace.name, user.name);

  function update<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    onDirty(true);
    if (errors[key] || errors.placeholders) setErrors((e) => ({ ...e, [key]: undefined, placeholders: undefined }));
  }

  function insert(key: string) {
    const token = `{${key}}`;
    if (lastField.current === "subject") insertAtCursor(subjectRef, form.subject, token, (v) => update("subject", v));
    else insertAtCursor(bodyRef, form.body, token, (v) => update("body", v));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {
      name: form.name.trim() ? undefined : "Give the template a name, such as “Invite to second interview”.",
      subject: form.subject.trim() ? undefined : "Write a subject line.",
      body: form.body.trim() ? undefined : "Write the message.",
      placeholders: placeholderError(form.subject, form.body),
    };
    setErrors(next);
    if (next.name || next.subject || next.body || next.placeholders) {
      setView("write");
      requestAnimationFrame(() => {
        if (next.name) nameRef.current?.focus();
        else if (next.subject || (next.placeholders && /\{/.test(form.subject))) subjectRef.current?.focus();
        else bodyRef.current?.focus();
      });
      return;
    }
    saveTemplate({
      id: template?.id ?? `t-${Date.now().toString(36)}`,
      name: form.name.trim(),
      kind: form.kind,
      subject: form.subject.trim(),
      body: form.body.trim(),
      builtIn: template?.builtIn ?? false,
      editedDaysAgo: 0,
    });
    toast({ message: template ? `“${form.name.trim()}” saved.` : `Template “${form.name.trim()}” added.` });
    onSaved();
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField ref={nameRef} label="Template name" value={form.name} onChange={(e) => update("name", e.target.value)} error={errors.name} />
        <SelectField
          strongLabel
          label="Used for"
          value={form.kind}
          disabled={template?.builtIn}
          onChange={(e) => update("kind", e.target.value as TemplateKind)}
        >
          {(Object.keys(templateKindLabels) as TemplateKind[]).map((k) => (
            <option key={k} value={k}>
              {templateKindLabels[k]}
            </option>
          ))}
        </SelectField>
      </div>
      {template?.builtIn ? (
        <p className="-mt-3 text-sm text-muted">
          This template comes with HireSorted, so what it is used for can’t change. You can change the words.
        </p>
      ) : null}

      <Segmented
        label="Show"
        value={view}
        onChange={setView}
        options={[
          { value: "write", label: "Write" },
          { value: "preview", label: "Preview" },
        ]}
      />

      {view === "write" ? (
        <div className="flex flex-col gap-4">
          <PlaceholderButtons onInsert={insert} />
          <TextField
            ref={subjectRef}
            label="Subject"
            value={form.subject}
            onFocus={() => (lastField.current = "subject")}
            onChange={(e) => update("subject", e.target.value)}
            error={errors.subject}
          />
          <TextArea
            ref={bodyRef}
            label="Message"
            rows={12}
            value={form.body}
            onFocus={() => (lastField.current = "body")}
            onChange={(e) => update("body", e.target.value)}
            error={errors.body}
            className="font-serif text-[16.5px]"
          />
          {errors.placeholders ? <FieldError>{errors.placeholders}</FieldError> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            How it reads for {values.full_name}, who applied for {values.job_title}.
          </p>
          <EmailPreview
            from={workspace.inbox.email || undefined}
            to={example?.email}
            subject={fillIn(form.subject, values)}
            body={fillIn(form.body, values)}
          />
        </div>
      )}

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{template ? "Save template" : "Add template"}</Button>
      </div>
    </form>
  );
}
