import "server-only";

// The virus scanner plugs in here, in step 9. ClamAV on our own server is the
// first choice. Nothing else in the app needs to change: fill in the two
// functions below.
//
// Until then there is no scanner. Files are never called clean. On a
// developer's own computer they can still be opened and read. In the live app
// importing and uploading stay switched off, and any file without a scan
// stays locked.

export type ScanAnswer =
  | "clean"
  | "unsafe"
  /** It didn't answer, or not in a way we understand. The CV waits and is tried again. */
  | "not-working";

/** Whether a scanner is set up. */
export function scannerConnected(): boolean {
  return false;
}

/** Scans one file. Only called when a scanner is connected. It must never answer "clean" without a scan. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function scanFile(bytes: Uint8Array): Promise<ScanAnswer> {
  return "not-working";
}

// ---------------------------------------------------------------------------
// The rules that follow from it. These stay as they are.
// ---------------------------------------------------------------------------

/** Files without a scan are only opened and read on a developer's own computer. */
export const unscannedIsFine = () => process.env.NODE_ENV === "development";

/** Whether CVs can be imported and uploaded. */
export const canImport = () => scannerConnected() || unscannedIsFine();

export const NO_SCANNER = "Importing and uploading are switched off until a virus scanner is connected.";
