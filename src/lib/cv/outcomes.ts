import type { FileKind } from "./file-kind";
import type { ReadProblem } from "./read-result";

// What can happen to a file or an email, and how it's said on screen. Used in
// the browser and on the server. Only the short codes are saved.

/** Why a file wasn't kept. */
export type FileProblem = ReadProblem | "unsafe" | "too-big" | "too-many";
export type ProblemFile = { name: string; problem: FileProblem; /** For "unsupported": what it really is. */ kind?: FileKind };

export type ImportOutcome =
  /** A new person. */
  | "imported"
  /** Another CV for someone who was already here. */
  | "merged"
  /** An upload of a file that person already has. */
  | "same-file"
  | "unreadable"
  | "unsafe"
  | "unsupported"
  | "too-big"
  | "not-cv"
  | "gone"
  | "failed";

const KIND_NAMES: Partial<Record<FileKind, string>> = {
  heic: "HEIC photos",
  webp: "WebP pictures",
  gif: "GIF pictures",
  tiff: "TIFF pictures",
  bmp: "BMP pictures",
  avif: "AVIF pictures",
  svg: "SVG pictures",
  rtf: "RTF files",
  html: "Web pages",
  program: "Programs",
};

/** One short sentence for a file that wasn't kept. */
export function problemText({ problem, kind }: Pick<ProblemFile, "problem" | "kind">): string {
  switch (problem) {
    case "password":
      return "Could not read. It has a password.";
    case "damaged":
      return "Could not read. The file is damaged.";
    case "limits":
      return "Could not read. It’s too long or too large inside for a CV.";
    case "unsafe":
      return "Not kept. The virus scanner found something unsafe in it.";
    case "too-big":
      return "Not kept. It’s over 10 MB.";
    case "too-many":
      return "Not kept. Only the first 10 files of an email are, up to 30 MB together.";
    case "unsupported":
      if (kind === "empty") return "Could not read. The file is empty.";
      return `${(kind && KIND_NAMES[kind]) ?? "Files of this type"} aren’t supported. Ask for a PDF, a Word file, or a JPG or PNG picture.`;
  }
}

/** The short label for an email or upload that didn't give a person. */
export const OUTCOME_LABEL: Record<ImportOutcome, string> = {
  imported: "Imported",
  merged: "Added to a person you have",
  "same-file": "Already in All CVs",
  unreadable: "Could not read",
  unsafe: "Unsafe file",
  unsupported: "File type not supported",
  "too-big": "Over 10 MB",
  "not-cv": "Not a CV",
  gone: "Not in your mailbox any more",
  failed: "Didn’t work",
};

const PROBLEMS: FileProblem[] = ["password", "damaged", "limits", "unsupported", "unsafe", "too-big", "too-many"];

/** The saved list, checked, because it comes back from the database as loose data. */
export function asProblemFiles(value: unknown): ProblemFile[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    const { name, problem, kind } = (item ?? {}) as Record<string, unknown>;
    if (typeof name !== "string" || !PROBLEMS.includes(problem as FileProblem)) return [];
    return [{ name, problem: problem as FileProblem, ...(typeof kind === "string" && { kind: kind as FileKind }) }];
  });
}
