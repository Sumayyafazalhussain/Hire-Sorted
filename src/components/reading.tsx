"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useImports } from "@/components/imports";
import { useToast } from "@/components/ui/toast";
import { NOT_READING, ReadingRunner, type HoldUntil, type ReadingState } from "@/lib/ai/reading-runner";
import type { HoldReason } from "@/lib/ai/readings";
import { askAi } from "@/lib/inbox-api";
import { useStore } from "@/lib/store";

type Reading = Omit<ReadingState, "hold" | "scoreHold"> & {
  /** Why reading waits, if it does. */
  hold: HoldUntil | null;
  /** Why scoring waits, if it does. */
  scoreHold: HoldUntil | null;
  /** Something changed that may need the AI: someone was added to a job, or a job was changed. */
  wake: () => void;
  /** For "Try again now" while everything waits. */
  tryNow: () => void;
  /** Gives CVs that stopped after three tries three new ones. Everyone's when no people are named. */
  retry: (people?: string[]) => Promise<void>;
  /**
   * HR asked to score people: in a closed job, after a changed requirement, or
   * after three tries. "again" is everyone in the job who was checked before.
   * Gives back how many.
   */
  score: (job: string, people?: string[] | "again") => Promise<number | null>;
};

const saved = (reason: HoldReason | null | undefined): HoldUntil | null => (reason ? { reason, seconds: null, when: null } : null);

const ReadingContext = createContext<Reading | null>(null);

/**
 * Around every screen after login, so reading and scoring go on while someone
 * moves between them. It needs an AI key, and never runs with invented data.
 */
export function ReadingProvider({ children }: { children: ReactNode }) {
  const { invented, settings, jobs } = useStore();
  const { imports } = useImports();
  const router = useRouter();
  const toast = useToast();
  const [runner] = useState(() => new ReadingRunner());
  const state = useSyncExternalStore(runner.subscribe, runner.getState, () => NOT_READING);

  // Saving another key starts it again. Opening a page only goes on with what was left.
  const key = invented ? undefined : settings.ai?.addedAt;
  const latest = useRef({ toast, jobs });
  useEffect(() => {
    latest.current = { toast, jobs };
  }, [toast, jobs]);
  useEffect(() => {
    if (!key) return;
    runner.start({
      changed: () => router.refresh(),
      finished: () => latest.current.toast({ message: "Finished reading CVs.", link: { label: "See CVs", href: "/cvs" } }),
      scored: (done) => {
        const title = done.length === 1 ? latest.current.jobs.find((job) => job.id === done[0].job)?.title : undefined;
        latest.current.toast({
          message: title ? `Finished scoring people for ${title}.` : "Finished scoring people.",
          link: { label: "See the ranking", href: done.length === 1 ? `/screening?job=${done[0].job}` : "/screening" },
        });
      },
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
  const savedScoreHold = settings.ai?.scoreHold;
  const value = useMemo<Reading>(
    () => ({
      ...state,
      hold: state.hold === undefined ? saved(savedHold) : state.hold,
      scoreHold: state.scoreHold === undefined ? saved(savedScoreHold) : state.scoreHold,
      tryNow: () => runner.tryNow(),
      wake: () => runner.wake(),
      retry: async (people) => {
        const { count, error } = await askAi<{ count: number }>("retry", people ? { people } : {});
        if (count === undefined) return toast({ message: error ?? "That didn’t work. Try again.", problem: true });
        router.refresh();
        runner.tryNow();
      },
      score: async (job, people) => {
        const { count, error } = await askAi<{ count: number }>("score", people === "again" ? { job, again: true } : people ? { job, people } : { job });
        if (count === undefined) {
          toast({ message: error ?? "That didn’t work. Try again.", problem: true });
          return null;
        }
        router.refresh();
        runner.tryNow();
        return count;
      },
    }),
    [state, savedHold, savedScoreHold, runner, router, toast],
  );
  return <ReadingContext.Provider value={value}>{children}</ReadingContext.Provider>;
}

export function useReading() {
  const reading = useContext(ReadingContext);
  if (!reading) throw new Error("useReading must be used inside ReadingProvider");
  return reading;
}
