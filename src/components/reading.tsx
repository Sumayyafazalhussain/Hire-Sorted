"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useImports } from "@/components/imports";
import { useToast } from "@/components/ui/toast";
import { NOT_READING, ReadingRunner, type ReadingState } from "@/lib/ai/reading-runner";
import type { Hold } from "@/lib/ai/readings";
import { askAi } from "@/lib/inbox-api";
import { useStore } from "@/lib/store";

type Reading = Omit<ReadingState, "hold"> & {
  /** Why everything waits, if it does. */
  hold: Hold | null;
  /** For "Try again now" while everything waits. */
  tryNow: () => void;
  /** Gives CVs that stopped after three tries three new ones. Everyone's when no people are named. */
  retry: (people?: string[]) => Promise<void>;
};

const ReadingContext = createContext<Reading | null>(null);

/**
 * Around every screen after login, so reading goes on while someone moves
 * between them. It needs an AI key, and never runs with invented data.
 */
export function ReadingProvider({ children }: { children: ReactNode }) {
  const { invented, settings } = useStore();
  const { imports } = useImports();
  const router = useRouter();
  const toast = useToast();
  const [runner] = useState(() => new ReadingRunner());
  const state = useSyncExternalStore(runner.subscribe, runner.getState, () => NOT_READING);

  // Saving another key starts it again. Opening a page only goes on with what was left.
  const key = invented ? undefined : settings.ai?.addedAt;
  const latestToast = useRef(toast);
  useEffect(() => {
    latestToast.current = toast;
  }, [toast]);
  useEffect(() => {
    if (!key) return;
    runner.start({
      changed: () => router.refresh(),
      finished: () => latestToast.current({ message: "Finished reading CVs.", link: { label: "See CVs", href: "/cvs" } }),
    });
    return () => runner.stop();
  }, [runner, router, key]);

  // New people came in, so there are new CVs to read.
  const arrived = imports.reduce((sum, i) => sum + i.finished, 0);
  useEffect(() => {
    if (arrived > 0) runner.wake();
  }, [runner, arrived]);

  // Until the server is asked, it's what was saved when the page was loaded.
  const savedHold = settings.ai?.hold;
  const value = useMemo<Reading>(
    () => ({
      ...state,
      hold: state.hold === undefined ? (savedHold ? { reason: savedHold, seconds: null } : null) : state.hold,
      tryNow: () => runner.tryNow(),
      retry: async (people) => {
        const { count, error } = await askAi<{ count: number }>("retry", people ? { people } : {});
        if (count === undefined) return toast({ message: error ?? "That didn’t work. Try again.", problem: true });
        router.refresh();
        runner.tryNow();
      },
    }),
    [state, savedHold, runner, router, toast],
  );
  return <ReadingContext.Provider value={value}>{children}</ReadingContext.Provider>;
}

export function useReading() {
  const reading = useContext(ReadingContext);
  if (!reading) throw new Error("useReading must be used inside ReadingProvider");
  return reading;
}
