"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { TrashIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FieldError, SelectField, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { deleteWorkspace as deleteWorkspaceOnServer, saveRetention } from "./actions";
import { SettingsPanel } from "./settings-panel";

const retentionOptions = [
  { months: 6, label: "6 months" },
  { months: 12, label: "12 months (suggested)" },
  { months: 18, label: "18 months" },
  { months: 24, label: "24 months" },
];

export function PrivacySettings() {
  const store = useStore();
  const { settings, setSettings, workspace } = store;
  const router = useRouter();
  const toast = useToast();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleteError, setDeleteError] = useState<string>();
  const [busy, startDeleting] = useTransition();
  const [savingRetention, startSavingRetention] = useTransition();
  const noteId = useId();
  const matches = typed.trim().toLowerCase() === workspace.name.trim().toLowerCase();

  function deleteWorkspace() {
    if (busy) return;
    setDeleteError(undefined);
    startDeleting(async () => {
      const result = await deleteWorkspaceOnServer({ typedName: typed });
      if (!result.done) {
        setDeleteError(result.error ?? "We couldn’t delete the workspace. Try again in a minute.");
        return;
      }
      const name = workspace.name;
      setDeleteOpen(false);
      setTyped("");
      store.resetWorkspace();
      router.push("/create-workspace");
      toast({ message: `${name} was deleted, with every CV in it.` });
    });
  }

  function changeRetention(months: number) {
    const before = settings.retentionMonths;
    // Show the choice straight away, and put it back if saving fails.
    setSettings({ ...settings, retentionMonths: months });
    startSavingRetention(async () => {
      const result = await saveRetention({ months });
      if (result.error) {
        setSettings({ ...settings, retentionMonths: before });
        toast({ message: result.error });
        return;
      }
      toast({ message: `CVs are now kept for ${months} months.` });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsPanel
        title="How long to keep CVs"
        description="Candidates you didn’t hire are deleted this long after their last update. Keeping CVs only as long as you need them is required by data protection laws in many countries. Your choice is saved now. Deleting by itself is coming later, so until then nobody is deleted unless you do it in All CVs."
      >
        <SelectField
          label="Keep CVs for"
          value={String(settings.retentionMonths)}
          aria-describedby={noteId}
          disabled={savingRetention}
          onChange={(e) => changeRetention(Number(e.target.value))}
          className="sm:max-w-xs"
        >
          {retentionOptions.map((o) => (
            <option key={o.months} value={o.months}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <div id={noteId} className="flex flex-col gap-2 rounded-xl bg-mist p-4 text-[15px]">
          <p className="font-bold">When a candidate is deleted, HireSorted removes:</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>their CV files and the text read from them</li>
            <li>their scores, statuses and notes for every job</li>
            <li>the emails you sent them from HireSorted</li>
          </ul>
          <p className="text-muted">
            Hired candidates are kept. The original emails stay in your company inbox. You can delete anyone sooner from{" "}
            All CVs.
          </p>
        </div>
      </SettingsPanel>

      <SettingsPanel
        tone="danger"
        title="Delete workspace"
        description={`Deletes ${workspace.name} for good: every job, CV, score, email and template. This can’t be undone.`}
      >
        <Button variant="danger" onClick={() => setDeleteOpen(true)} className="sm:self-start">
          <TrashIcon width={18} height={18} />
          Delete workspace
        </Button>
      </SettingsPanel>

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${workspace.name}?`}
        confirmLabel="Delete workspace"
        danger
        busy={busy}
        confirmDisabled={!matches}
        onConfirm={deleteWorkspace}
        onCancel={() => {
          if (busy) return;
          setDeleteOpen(false);
          setTyped("");
          setDeleteError(undefined);
        }}
      >
        <p>Every job, CV, score, email and template is deleted. Your login stays, so you can start a new workspace.</p>
        <TextField
          label={`Type ${workspace.name} to confirm`}
          autoComplete="off"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setDeleteError(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (matches && !busy) deleteWorkspace();
            }
          }}
        />
        <div role="alert" className="empty:hidden">
          {deleteError ? <FieldError>{deleteError}</FieldError> : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}
