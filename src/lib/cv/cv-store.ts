import "server-only";

import { openForMyWorkspace } from "@/lib/supabase/secret";
import type { HoldReason, ImportProgress, UploadLink } from "./imports";
import type { ImportOutcome, ProblemFile } from "./outcomes";
import type { Duplicate, Known } from "./sort-files";

// What the server's secret key is used for with CVs: the import list, saving
// people and their files, making the links to upload and open a file, and
// deleting. Everything here only works on the workspace of the person who is
// signed in (see supabase/secret.ts).

const BUCKET = "cv-files";
/** How long a link to open a file works. */
export const LINK_SECONDS = 5 * 60;

export type ClaimedItem = {
  id: string;
  source: "inbox" | "upload";
  file_name: string | null;
  email: { id: string; uid: number | null; uid_validity: string | null; fingerprint: string } | null;
};
export type Claim =
  | { answer: "work"; ticket: string; items: ClaimedItem[] }
  | { answer: "busy" | "idle" }
  | { answer: "held"; reason: HoldReason; seconds: number };

export type PersonToSave = {
  joins: string | null;
  /** Everyone they were compared with. */
  seen: string[];
  full_name: string;
  email: string | null;
  phone: string | null;
  details_from: "cv" | "email" | "file";
  shares_email: boolean;
  scanned: boolean;
  duplicates: Duplicate[];
  files: {
    path: string;
    name: string;
    type: "pdf" | "word" | "image";
    size: number;
    scanned: boolean;
    scan_status: "pending" | "clean";
    sha256: string;
    text: string;
  }[];
};

export type StoredFile = { id: string; storage_path: string; file_name: string; file_type: "pdf" | "word" | "image"; scan_status: "pending" | "clean" | "infected" };

/** The database or the file storage didn't do what was asked. */
export class StoreError extends Error {
  constructor() {
    super("The database or the file storage refused.");
    this.name = "StoreError";
  }
}

/** Their own message could repeat what was sent, so only the code is written down. */
function refused(what: string, code: unknown): never {
  console.error(`CVs: ${what} was refused (${typeof code === "string" || typeof code === "number" ? code : "no code"}).`);
  throw new StoreError();
}

export type CvStore = NonNullable<Awaited<ReturnType<typeof openCvStore>>>;

/** Null when nobody is signed in, or they have no workspace. */
export async function openCvStore() {
  const mine = await openForMyWorkspace();
  if (!mine) return null;
  const { supabase, workspaceId, userId, isAdmin } = mine;
  const storage = supabase.storage.from(BUCKET);

  async function call<T>(name: string, values: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.rpc(name, { p_workspace: workspaceId, ...values });
    if (error) refused(name, error.code);
    return data as T;
  }

  /** Files that are already gone are fine. Never touches another workspace's folder. */
  async function removeFiles(paths: string[]): Promise<void> {
    if (paths.some((path) => !path.startsWith(`${workspaceId}/`))) refused("deleting a file elsewhere", "folder");
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await storage.remove(paths.slice(i, i + 100));
      if (error) refused("deleting files", (error as { statusCode?: string }).statusCode);
    }
  }

  const uploadPath = (item: string) => `${workspaceId}/uploads/${item}`;

  return {
    workspaceId,
    isAdmin,
    removeFiles,

    async workspaceExists(): Promise<boolean> {
      const { data, error } = await supabase.from("workspaces").select("id").eq("id", workspaceId).maybeSingle();
      if (error) refused("finding the workspace", error.code);
      return data !== null;
    },

    startImport: (jobId: string, emails: string[]) =>
      call<{ answer: "started"; import: string; total: number } | { answer: "no-job" | "nothing" }>("start_inbox_import", {
        p_user: userId,
        p_job: jobId,
        p_emails: emails,
      }),

    /** Notes the files that are coming, and makes a link for each one. */
    async startUpload(jobId: string | null, names: string[]): Promise<{ import: string; links: UploadLink[] } | "no-job" | "too-many"> {
      const started = await call<{ answer: "started"; import: string; items: string[] } | { answer: "no-job" | "too-many" }>("start_upload", {
        p_user: userId,
        p_job: jobId,
        p_files: names,
      });
      if (started.answer !== "started") return started.answer;
      const links: UploadLink[] = [];
      for (let i = 0; i < started.items.length; i += 10) {
        links.push(
          ...(await Promise.all(
            started.items.slice(i, i + 10).map(async (item) => {
              const { data, error } = await storage.createSignedUploadUrl(uploadPath(item));
              if (error) refused("making an upload link", (error as { statusCode?: string }).statusCode);
              return { item, path: data.path, token: data.token };
            }),
          )),
        );
      }
      return { import: started.import, links };
    },

    claim: (input: { most: number; seconds: number; sending: string[]; now: boolean }) =>
      call<Claim>("claim_import_items", { p_most: input.most, p_seconds: input.seconds, p_sending: input.sending, p_now: input.now }),

    release: (ticket: string, items: string[], options: { failed?: boolean; hold?: { reason: HoldReason; seconds: number } } = {}) =>
      call<void>("release_import_items", {
        p_ticket: ticket,
        p_items: items,
        p_failed: options.failed === true,
        p_hold: options.hold?.reason ?? null,
        p_hold_seconds: options.hold?.seconds ?? 0,
      }),

    findPeopleLike: (person: { email: string | null; phone: string | null; sha256: string[] }) =>
      call<Known[]>("find_people_like", { p_email: person.email, p_phone: person.phone, p_sha256: person.sha256 }),

    save: (input: { item: string; ticket: string; outcome: ImportOutcome; people: PersonToSave[]; problems: ProblemFile[] }) =>
      call<{ answer: "saved" | "look-again" | "gone" }>("save_cvs", {
        p_item: input.item,
        p_ticket: input.ticket,
        p_outcome: input.outcome,
        p_people: input.people,
        p_file_problems: input.problems,
      }),

    async cancel(imports: string[]): Promise<void> {
      await removeFiles(await call<string[]>("cancel_imports", { p_imports: imports }));
    },

    progress: (watch: string[]) => call<ImportProgress[]>("import_progress", { p_watch: watch }),

    ourAddresses: () => call<{ inbox: string | null; members: string[] }>("our_addresses"),

    /** Clears away unfinished uploads after a day. Gives back how many there were. */
    async tidy(): Promise<number> {
      const { removed, files } = await call<{ removed: number; files: string[] }>("tidy_imports");
      await removeFiles(files);
      return removed;
    },

    /** The file as it was uploaded, before any check. Null when it isn't there. */
    async readUpload(item: string): Promise<Buffer | null> {
      const { data, error } = await storage.download(uploadPath(item));
      if (error) {
        const { status, statusCode } = error as { status?: number; statusCode?: string };
        if (status === 404 || status === 400 || statusCode === "404") return null;
        refused("reading an upload", statusCode ?? status);
      }
      return Buffer.from(await data.arrayBuffer());
    },
    removeUpload: (item: string) => removeFiles([uploadPath(item)]),

    /** Stores a checked file, with the type it really has. Trying again writes over it. */
    async storeFile(name: string, bytes: Uint8Array, contentType: string): Promise<string> {
      const path = `${workspaceId}/cvs/${name}`;
      // Browsers shouldn't keep a copy. The storage's own cache keeps an opened
      // file until its link expires, and lets go within a minute of a deletion.
      const { error } = await storage.upload(path, bytes, { contentType, upsert: true, cacheControl: "0" });
      if (error) refused("storing a file", (error as { statusCode?: string }).statusCode);
      return path;
    },

    async findFile(id: string): Promise<StoredFile | null> {
      const { data, error } = await supabase
        .from("cv_files")
        .select("id, storage_path, file_name, file_type, scan_status")
        .eq("workspace_id", workspaceId)
        .eq("id", id)
        .maybeSingle();
      if (error) refused("finding a file", error.code);
      return data as StoredFile | null;
    },

    async readFile(file: StoredFile): Promise<Buffer> {
      const { data, error } = await storage.download(file.storage_path);
      if (error) refused("reading a file", (error as { statusCode?: string }).statusCode);
      return Buffer.from(await data.arrayBuffer());
    },

    /** Notes what the virus scanner said. An unsafe file is deleted; its line stays, so people know. */
    async noteScan(file: StoredFile, answer: "clean" | "infected"): Promise<void> {
      if (answer === "infected") await removeFiles([file.storage_path]);
      const { error } = await supabase
        .from("cv_files")
        .update({ scan_status: answer, virus_scanned_at: new Date().toISOString() })
        .eq("workspace_id", workspaceId)
        .eq("id", file.id);
      if (error) refused("noting a scan", error.code);
    },

    /** A link that opens this one file for 5 minutes. */
    async linkTo(file: StoredFile): Promise<string> {
      const { data, error } = await storage.createSignedUrl(
        file.storage_path,
        LINK_SECONDS,
        // Browsers can't show Word files, so those are downloaded with their own name.
        file.file_type === "word" ? { download: file.file_name } : undefined,
      );
      if (error) refused("making a link", (error as { statusCode?: string }).statusCode);
      return data.signedUrl;
    },

    /**
     * Deletes people for good: first their files, then everything else. When
     * it stops halfway, the people are still listed and deleting them again
     * finishes it.
     */
    async deletePeople(people: string[]): Promise<number> {
      for (let i = 0; i < 5; i++) {
        const files = await call<string[]>("files_of_people", { p_people: people });
        await removeFiles(files);
        const result = await call<{ answer: "deleted" | "look-again"; count?: number }>("delete_people", {
          p_user: userId,
          p_people: people,
          p_removed: files,
        });
        if (result.answer === "deleted") return result.count ?? 0;
        // A CV of theirs came in just now. Look again.
      }
      return refused("deleting people", "busy");
    },

    /** Deletes the workspace with everything in it, files first. False when this person isn't its admin. */
    async deleteWorkspace(): Promise<boolean> {
      if (!isAdmin) return false;
      const removeAll = async () => {
        for (let i = 0; i < 100; i++) {
          const files = await call<string[]>("files_of_workspace");
          if (files.length === 0) return;
          await removeFiles(files);
        }
        refused("deleting every file", "too many");
      };
      await removeAll();
      const deleted = await call<boolean>("delete_workspace", { p_user: userId });
      // An import that was running may have stored one more.
      if (deleted) await removeAll();
      return deleted;
    },
  };
}
