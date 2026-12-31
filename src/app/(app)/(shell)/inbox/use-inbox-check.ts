"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { askInbox } from "@/lib/inbox-api";

type CheckAnswer = {
  answer: "done" | "none" | "busy" | "fresh" | "stopped" | "problem";
  added: number;
  more: boolean;
};
export type CheckOutcome = { added: number; error?: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Checks the real inbox when the Inbox screen opens, and when `check` is
 * called. The server decides whether it's time: opening the screen again
 * within 5 minutes does nothing. The page stays usable all the while.
 */
export function useInboxCheck(connected: boolean) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const running = useRef<Promise<CheckOutcome> | null>(null);

  const run = useCallback(
    async (auto: boolean): Promise<CheckOutcome> => {
      // Opening the screen often ends in "not yet", so don't flash a message.
      const show = setTimeout(() => setChecking(true), auto ? 700 : 0);
      let added = 0;
      let error: string | undefined;
      let changed = false;
      let askAuto = auto;
      let busyTries = 0;
      for (let rounds = 0; rounds < 10; ) {
        const result = await askInbox<CheckAnswer>("check", { auto: askAuto });
        added += result.added ?? 0;
        if (result.answer === "busy" && busyTries < 45) {
          // Another tab is checking. Wait for it, then show what it found.
          busyTries++;
          changed = true;
          askAuto = true;
          await wait(3000);
          continue;
        }
        if (result.answer !== "fresh" && result.answer !== "stopped") changed = true;
        error = result.error;
        if (result.answer !== "done" || !result.more) break;
        // Stopped for time. Show these, and go on with the rest.
        router.refresh();
        askAuto = false;
        rounds++;
      }
      clearTimeout(show);
      setChecking(false);
      if (changed) router.refresh();
      return { added, error };
    },
    [router],
  );

  const start = useCallback(
    (auto: boolean) => {
      const mine = run(auto).finally(() => {
        if (running.current === mine) running.current = null;
      });
      running.current = mine;
      return mine;
    },
    [run],
  );

  // Next.js keeps this page alive after you leave it, and runs this again
  // each time you come back.
  useEffect(() => {
    if (connected && !running.current) void start(true);
  }, [connected, start]);

  /** For the button. If the page is already checking by itself, this waits, then looks once more. */
  async function check(): Promise<CheckOutcome> {
    let before = 0;
    if (running.current) {
      setChecking(true);
      before = (await running.current).added;
    }
    const outcome = await start(false);
    return { ...outcome, added: outcome.added + before };
  }

  return { checking, check };
}
