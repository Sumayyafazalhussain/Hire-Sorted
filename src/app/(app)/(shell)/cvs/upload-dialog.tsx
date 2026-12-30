"use client";

import { useRef, useState, type DragEvent } from "react";
import { AiKeyNotice, useAiReady } from "@/components/ai-key-notice";
import { AlertIcon, CheckIcon, CloseIcon, FileIcon, ImageFileIcon, UploadIcon } from "@/components/icons";
import { ProgressBar } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField } from "@/components/ui/fields";
import type { FileType } from "@/lib/fake-data";
import { fileSize } from "@/lib/people";
import { useStore, type UploadPlan } from "@/lib/store";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 50;
const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png";

type Picked = { key: string; name: string; size: number; type: FileType | null; error?: string };
type Step = "choose" | "uploading" | "done";
type Result = { plan: UploadPlan; skipped: number; jobTitle?: string };

function typeOf(name: string): FileType | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "doc" || ext === "docx") return "word";
  if (ext === "jpg" || ext === "jpeg" || ext === "png") return "image";
  return null;
}

function check(file: { name: string; size: number }): Picked {
  const type = typeOf(file.name);
  const error = !type
    ? "Not a PDF, Word or image file"
    : file.size > MAX_BYTES
      ? `${fileSize(file.size)}. The limit is 10 MB`
      : file.size === 0
        ? "The file is empty"
        : undefined;
  return { key: `${file.name}-${file.size}`, name: file.name, size: file.size, type, error };
}

/** Upload CVs from the computer or phone. Each one is checked, then read by the AI. */
export function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<Step>("choose");
  return (
    <Dialog
      open={open}
      onClose={() => {
        // A short upload can't be stopped halfway. It takes a few seconds.
        if (step === "uploading") return;
        setStep("choose");
        onClose();
      }}
      wide
      title={step === "done" ? "Upload finished" : "Upload CVs"}
      description={step === "choose" ? "Add CVs that didn’t come through your inbox, such as ones handed in on paper and scanned." : undefined}
    >
      {open ? (
        <UploadBody
          step={step}
          setStep={setStep}
          onDone={() => {
            setStep("choose");
            onClose();
          }}
        />
      ) : null}
    </Dialog>
  );
}

function UploadBody({ step, setStep, onDone }: { step: Step; setStep: (s: Step) => void; onDone: () => void }) {
  const store = useStore();
  const aiReady = useAiReady();
  const openJobs = store.jobs.filter((j) => j.status === "open");
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [files, setFiles] = useState<Picked[]>([]);
  const [jobId, setJobId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const ready = files.filter((f) => !f.error);
  const blocked = files.length - ready.length;

  function addFiles(list: FileList | File[]) {
    const incoming = [...list].map(check);
    const keys = new Set(files.map((f) => f.key));
    const next = [...files, ...incoming.filter((f) => !keys.has(f.key))];
    const tooMany = next.length > MAX_FILES;
    setFiles(tooMany ? next.slice(0, MAX_FILES) : next);
    setError(tooMany ? `Choose up to ${MAX_FILES} files at a time. The first ${MAX_FILES} are kept.` : undefined);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }

  function upload() {
    if (!aiReady) return;
    if (ready.length === 0) {
      setError(files.length ? "None of these files can be uploaded. Choose PDF, Word or image files up to 10 MB." : "Choose at least one CV to upload.");
      return;
    }
    const plan = store.planUpload(
      ready.map((f) => ({ name: f.name, type: f.type ?? "pdf" })),
      jobId || null,
    );
    const jobTitle = openJobs.find((j) => j.id === jobId)?.title;
    setStep("uploading");
    setProgress(0);
    // Pretend: check each file for viruses, then let the AI read it.
    let done = 0;
    const tick = () => {
      done = Math.min(ready.length, done + 1);
      setProgress((done / ready.length) * 100);
      if (done < ready.length) {
        setTimeout(tick, 420);
        return;
      }
      setTimeout(() => {
        store.applyUpload(plan);
        setResult({ plan, skipped: blocked, jobTitle });
        setStep("done");
      }, 350);
    };
    setTimeout(tick, 300);
  }

  if (step === "uploading") {
    const done = Math.round((progress / 100) * ready.length);
    return (
      <div className="flex flex-col gap-3 py-4" aria-live="polite">
        <ProgressBar value={progress} label={`Checking and reading ${done} of ${ready.length} CVs…`} />
        <p className="text-sm text-muted">Each file is checked for viruses before the AI reads it.</p>
      </div>
    );
  }

  if (step === "done" && result) {
    const { plan, skipped, jobTitle } = result;
    const lines = [
      plan.added.length
        ? jobTitle
          ? `${plan.added.length} new ${plan.added.length === 1 ? "candidate" : "candidates"} added to ${jobTitle}, scored and ranked.`
          : `${plan.added.length} new ${plan.added.length === 1 ? "CV" : "CVs"} added to All CVs. Add them to a job when you are ready.`
        : null,
      plan.merged.length
        ? `${plan.merged.map((m) => m.name).join(", ")} ${plan.merged.length === 1 ? "was" : "were"} already in All CVs. Kept as one person, with ${plan.merged.every((m) => m.files === 1) ? "both CVs" : "every CV"} stored.`
        : null,
      plan.repeated.length
        ? `${plan.repeated.join(", ")} ${plan.repeated.length === 1 ? "was" : "were"} in more than one file. Kept as one person, with every CV stored.`
        : null,
      skipped ? `${skipped} ${skipped === 1 ? "file was" : "files were"} skipped: not a PDF, Word or image file, or larger than 10 MB.` : null,
    ].filter(Boolean);
    return (
      <div role="status" className="flex flex-col gap-5">
        <p className="flex items-center gap-2 text-[17px] font-bold">
          <CheckIcon className="text-status-hired" />
          {ready.length} {ready.length === 1 ? "CV" : "CVs"} uploaded
        </p>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px]">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="flex flex-col-reverse gap-2 border-t border-line-soft pt-5 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={() => {
              setFiles([]);
              setResult(null);
              setStep("choose");
            }}
          >
            Upload more
          </Button>
          {plan.jobId ? (
            <ButtonLink href={`/screening?job=${plan.jobId}`} variant="secondary" onClick={onDone}>
              Review candidates
            </ButtonLink>
          ) : null}
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Every uploaded CV is read by the AI, so there must be a key. */}
      {aiReady ? null : <AiKeyNotice>No AI key is added, so uploaded CVs can’t be read.</AiKeyNotice>}

      {/* Drop files here on a laptop; on a phone the button opens the files or camera roll. */}
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepth.current++;
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          dragging ? "border-pen bg-pen-tint/60" : "border-line-strong bg-mist"
        }`}
      >
        <UploadIcon width={28} height={28} className={dragging ? "text-pen" : "text-muted"} />
        <p className="hidden font-bold sm:block">{dragging ? "Drop the files to add them" : "Drag CV files here"}</p>
        <Button variant="secondary" onClick={() => inputRef.current?.click()} className="max-sm:w-full">
          {files.length ? "Choose more files" : "Choose files"}
        </Button>
        <p className="text-sm text-muted">PDF, Word or image files, up to 10 MB each. You can choose several at once.</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            // Let the same file be chosen again after removing it.
            e.target.value = "";
          }}
        />
      </div>

      {files.length ? (
        <section aria-label="Chosen files" className="flex flex-col gap-2">
          <p role="status" className="text-[15px] text-muted">
            {ready.length} ready to upload
            {blocked ? `. ${blocked} can’t be uploaded` : ""}.
          </p>
          <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
            {files.map((f) => (
              <li key={f.key} className="flex items-center gap-3 py-2 pl-3 pr-1">
                {f.type === "image" ? (
                  <ImageFileIcon width={18} height={18} className="shrink-0 text-muted" />
                ) : (
                  <FileIcon width={18} height={18} className="shrink-0 text-muted" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px]">{f.name}</p>
                  {f.error ? (
                    <p className="flex items-center gap-1 text-sm text-danger">
                      <AlertIcon width={14} height={14} className="shrink-0" />
                      {f.error}
                    </p>
                  ) : (
                    <p className="text-sm text-muted">{fileSize(f.size)}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFiles((list) => list.filter((x) => x.key !== f.key))}
                  aria-label={`Remove ${f.name}`}
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-desk hover:text-ink"
                >
                  <CloseIcon width={16} height={16} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <SelectField strongLabel label="Add to a job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
        <option value="">Don’t add to a job yet</option>
        {openJobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.title} ({j.code})
          </option>
        ))}
      </SelectField>
      <p className="-mt-4 text-sm text-muted">
        {jobId
          ? "The AI reads each CV and scores it against this job."
          : "The CVs stay in All CVs. You can add them to a job later."}{" "}
        Someone who is already in All CVs stays one person, with both CVs stored.
      </p>

      {error ? <FieldError>{error}</FieldError> : null}

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={upload} disabled={!aiReady}>
          <UploadIcon width={18} height={18} />
          {ready.length ? `Upload ${ready.length} ${ready.length === 1 ? "CV" : "CVs"}` : "Upload CVs"}
        </Button>
      </div>
    </div>
  );
}
