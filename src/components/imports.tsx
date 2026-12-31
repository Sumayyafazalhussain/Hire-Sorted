"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useToast } from "@/components/ui/toast";
import { ImportRunner, NOTHING, type FileToSend, type RunnerState, type ShownImport } from "@/lib/cv/import-runner";
import { useStore } from "@/lib/store";

type Imports = RunnerState & {
  /** False in the live app until a virus scanner is connected. */
  canImport: boolean;
  startImport: (jobId: string, emails: string[]) => Promise<{ error?: string; nothing?: boolean }>;
  startUpload: (jobId: string | null, files: FileToSend[]) => Promise<{ error?: string }>;
  cancel: (id: string) => Promise<void>;
  tryNow: () => void;
  dismiss: (id: string) => void;
  dismissRemoved: () => void;
};

const ImportsContext = createContext<Imports | null>(null);

const people = (n: number) => `${n} new ${n === 1 ? "person" : "people"}`;

/**
 * Around every screen after login, so an import goes on while someone moves
 * between them. When the app opens, it goes on with what was still waiting.
 */
export function ImportsProvider({ canImport, children }: { canImport: boolean; children: ReactNode }) {
  const { invented, jobs } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [runner] = useState(() => new ImportRunner());
  const state = useSyncExternalStore(runner.subscribe, runner.getState, () => NOTHING);

  const finished = useCallback(
    (done: ShownImport) => {
      const job = jobs.find((j) => j.id === done.jobId);
      const link = { label: "See CVs", href: job ? `/cvs?job=${job.id}` : "/cvs" };
      if (done.cancelled) return toast({ message: done.source === "inbox" ? "Import stopped." : "Upload stopped." });
      if (done.newPeople > 0) return toast({ message: `${people(done.newPeople)}${job ? ` for ${job.title}` : " in All CVs"}.`, link });
      toast({ message: done.source === "inbox" ? "Import finished." : "Upload finished." });
    },
    [jobs, toast],
  );
  // The import outlives a change of the job list, so it always calls the newest one.
  const latest = useRef(finished);
  useEffect(() => {
    latest.current = finished;
  }, [finished]);

  useEffect(() => {
    // Invented data is never sent anywhere, and no import runs beside it.
    if (invented) return;
    runner.start({ changed: () => router.refresh(), finished: (done) => latest.current(done) });
    return () => runner.stop();
  }, [runner, router, invented]);

  // Files that are still being sent would be lost, so the browser asks first.
  const sending = state.imports.some((i) => i.sending?.active);
  useEffect(() => {
    if (!sending) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [sending]);

  const value = useMemo<Imports>(
    () => ({
      ...state,
      canImport,
      startImport: (jobId, emails) => runner.startImport(jobId, emails),
      startUpload: (jobId, files) => runner.startUpload(jobId, files),
      cancel: async (id) => {
        const { error } = await runner.cancel(id);
        if (error) toast({ message: error, problem: true });
      },
      tryNow: () => runner.tryNow(),
      dismiss: (id) => runner.dismiss(id),
      dismissRemoved: () => runner.dismissRemoved(),
    }),
    [state, canImport, runner, toast],
  );
  return <ImportsContext.Provider value={value}>{children}</ImportsContext.Provider>;
}

export function useImports() {
  const imports = useContext(ImportsContext);
  if (!imports) throw new Error("useImports must be used inside ImportsProvider");
  return imports;
}
