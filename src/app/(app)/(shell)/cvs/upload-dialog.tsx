"use client";

import { useRef, useState, type DragEvent } from "react";
import { AiKeyNotice, useAiReady } from "@/components/ai-key-notice";
import { useImports } from "@/components/imports";
import { AlertIcon, CheckIcon, CloseIcon, FileIcon, ImageFileIcon, UploadIcon } from "@/components/icons";
import { ProgressBar } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, SelectField } from "@/components/ui/fields";
import { CAN_BE_A_CV, HEAD_BYTES, kindOf, type FileKind } from "@/lib/cv/file-kind";
import { MAX_BYTES, MAX_FILES } from "@/lib/cv/limits";
import { problemText } from "@/lib/cv/outcomes";
import type { FileType } from "@/lib/fake-data";
import { fileSize } from "@/lib/people";
import { useStore, type UploadPlan } from "@/lib/store";

const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png";

type Picked = {
  key: string;
  name: string;
  size: number;
  type: FileType | null;
  error?: string;
  /** For real uploads: the file, and the type its content has. */
  file?: File;
  contentType?: string;
};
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

const KINDS: Partial<Record<FileKind, { type: FileType; contentType: string }>> = {
  pdf: { type: "pdf", contentType: "application/pdf" },
  zip: { type: "word", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  ole: { type: "word", contentType: "application/msword" },
  jpeg: { type: "image", contentType: "image/jpeg" },
  png: { type: "image", contentType: "image/png" },
};

/**
 * The same first checks as the server's, so a wrong file is refused before
 * it's sent. It looks at the content, not at the name. The server checks
 * every file again, and more.
 */
async function checkContent(file: File): Promise<Picked> {
  const picked = { key: `${file.name}-${file.size}-${file.lastModified}`, name: file.name, size: file.size, type: typeOf(file.name) };
  let kind: FileKind;
  try {
    kind = kindOf(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
  } catch {
    return { ...picked, error: "This file can’t be opened. Choose it again." };
  }
  const known = KINDS[kind];
  if (!known || !CAN_BE_A_CV.has(kind)) return { ...picked, error: problemText({ problem: "unsupported", kind }) };
  if (file.size > MAX_BYTES) return { ...picked, type: known.type, error: "Over the limit of 10 MB." };
  return { ...picked, ...known, file };
}

/** Upload CVs from the computer or phone. Each one is checked before it's saved. */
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
  const { invented, settings } = store;
  const { startUpload } = useImports();
  // Only the pretend upload reads CVs with AI. A real one saves them without.
  const aiReady = useAiReady() || !invented;
  const openJobs = store.jobs.filter((j) => j.status === "open");
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [files, setFiles] = useState<Picked[]>([]);
  const [jobId, setJobId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [starting, setStarting] = useState(false);
  // Two clicks in the same instant both come before `starting` is set.
  const startSent = useRef(false);

  const ready = files.filter((f) => !f.error);
  const blocked = files.length - ready.length;

  async function addFiles(list: FileList | File[]) {
    // Looking inside takes a moment, so more files can be added meanwhile.
    const chosen = [...list];
    const incoming = invented ? chosen.map(check) : await Promise.all(chosen.slice(0, MAX_FILES + 1).map(checkContent));
    const known = new Set(files.map((f) => f.key));
    const tooMany = known.size + incoming.filter((f) => !known.has(f.key)).length > MAX_FILES;
    setFiles((now) => {
      const keys = new Set(now.map((f) => f.key));
      return [...now, ...incoming.filter((f) => !keys.has(f.key))].slice(0, MAX_FILES);
    });
    setError(tooMany ? `Choose up to ${MAX_FILES} files at a time. The first ${MAX_FILES} are kept.` : undefined);
  }

  /** Starts a real upload. It goes on in the background, and All CVs shows how far it is. */
  async function uploadForReal() {
    if (startSent.current) return;
    startSent.current = true;
    setStarting(true);
    setError(undefined);
    const { error } = await startUpload(
      jobId || null,
      ready.flatMap(({ file, contentType }) => (file && contentType ? [{ file, type: contentType }] : [])),
    );
    startSent.current = false;
    setStarting(false);
    if (error) return setError(error);
    onDone();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
  }

  function upload() {
    if (!aiReady) return;
    if (ready.length === 0) {
      setError(files.length ? "None of these files can be uploaded. Choose PDF, Word, JPG or PNG files up to 10 MB." : "Choose at least one CV to upload.");
      return;
    }
    if (!invented) return void uploadForReal();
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
        <p className="text-sm text-muted">PDF, Word, JPG or PNG files, up to 10 MB each. You can choose several at once.</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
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
                    <p className="flex items-start gap-1 text-sm text-danger">
                      <AlertIcon width={14} height={14} className="mt-[3px] shrink-0" />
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
        {!jobId
          ? "The CVs stay in All CVs. You can add them to a job later."
          : invented
            ? "The AI reads each CV and scores it against this job."
            : `Each person is added to this job, with the status New. ${settings.ai ? "The AI reads their CVs and scores them next." : "They’re scored once an AI key is added."}`}{" "}
        Someone who is already in All CVs stays one person, with both CVs stored.
      </p>

      {error ? <FieldError>{error}</FieldError> : null}

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col-reverse gap-2 border-t border-line-soft bg-paper px-5 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={upload} disabled={!aiReady} busy={starting} busyLabel="Starting…">
          <UploadIcon width={18} height={18} />
          {ready.length ? `Upload ${ready.length} ${ready.length === 1 ? "CV" : "CVs"}` : "Upload CVs"}
        </Button>
      </div>
    </div>
  );
}
