// Says what a file really is, from its first bytes. The name and the type a
// sender or a browser gives are never trusted: "cv.pdf" can be anything.
// Used in the browser, to say so before uploading, and again on the server.

export type FileKind =
  | "pdf"
  /** Word from 2007 and later. The server also checks that it holds a Word document. */
  | "zip"
  /** Old Office files, and new ones with a password. The server checks which. */
  | "ole"
  | "jpeg"
  | "png"
  | "heic"
  | "webp"
  | "gif"
  | "tiff"
  | "bmp"
  | "avif"
  | "svg"
  | "rtf"
  | "html"
  | "program"
  | "empty"
  | "unknown";

/** How many bytes `kindOf` needs. */
export const HEAD_BYTES = 1024;

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
const starts = (bytes: Uint8Array, ...want: number[]) => want.every((b, i) => bytes[i] === b);

export function kindOf(head: Uint8Array): FileKind {
  if (head.length === 0) return "empty";
  if (starts(head, 0xff, 0xd8, 0xff)) return "jpeg";
  if (starts(head, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(head, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return "ole";
  if (starts(head, 0x50, 0x4b, 0x03, 0x04) || starts(head, 0x50, 0x4b, 0x05, 0x06)) return "zip";
  if (starts(head, 0x4d, 0x5a) || starts(head, 0x7f, 0x45, 0x4c, 0x46) || starts(head, 0x23, 0x21)) return "program";
  if (text(head, 0, 4) === "GIF8") return "gif";
  if (text(head, 0, 4) === "RIFF" && text(head, 8, 12) === "WEBP") return "webp";
  if (starts(head, 0x49, 0x49, 0x2a, 0x00) || starts(head, 0x4d, 0x4d, 0x00, 0x2a)) return "tiff";
  if (text(head, 0, 5) === "{\\rtf") return "rtf";
  if (text(head, 4, 8) === "ftyp") {
    const brands = text(head, 8, 40);
    if (/avif|avis/.test(brands)) return "avif";
    if (/hei[cfxms]|hev[cxms]|mif1|msf1/.test(brands)) return "heic";
    return "unknown";
  }
  // A PDF may have a few other bytes in front of it.
  const start = text(head, 0, Math.min(head.length, HEAD_BYTES));
  if (start.includes("%PDF-")) return "pdf";
  if (text(head, 0, 2) === "BM" && head.length > 26) return "bmp";
  if (/^\s*(?:\u00ef\u00bb\u00bf)?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!doctype svg[^>]*>\s*)?<svg[\s>]/i.test(start)) return "svg";
  if (/<!doctype html|<html[\s>]|<script[\s>]/i.test(start)) return "html";
  return "unknown";
}

/** Kinds that can be a CV here. */
export const CAN_BE_A_CV: ReadonlySet<FileKind> = new Set(["pdf", "zip", "ole", "jpeg", "png"]);
