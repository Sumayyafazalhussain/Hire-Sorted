"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertIcon } from "@/components/icons";
import { useReading } from "@/components/reading";
import { ProgressBar } from "@/components/ui/bits";
import { Button, linkClass } from "@/components/ui/button";
import { holdText } from "@/lib/ai/readings";
import type { RealPerson } from "@/lib/cvs";
import { useStore } from "@/lib/store";

/** How far reading CVs with AI is, why it's waiting, and the CVs that stopped after three tries. */
export function ReadingPanel({ people }: { people: RealPerson[] }) {
  const { settings, isAdmin } = useStore();
  const { progress, hold, offline, tryNow, retry } = useReading();
  const [retrying, setRetrying] = useState(false);
  const { ai } = settings;
  if (!ai) return null;
  const failed = people.filter((p) => p.failed).length;
  const done = progress ? progress.read + progress.failed : 0;
  const total = progress ? done + progress.left : 0;
  const needsSettings = hold?.reason === "key" || hold?.reason === "access";

  return (
    <>
      {progress ? (
        <section aria-label="Reading CVs" className="toast-in flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 md:p-5">
          <ProgressBar
            value={(done / total) * 100}
            label={hold || offline ? `${done} of ${total} ${total === 1 ? "CV" : "CVs"} read` : `Reading ${done} of ${total} ${total === 1 ? "CV" : "CVs"} with AI…`}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div role="status" className="min-w-0 text-[15px] text-muted">
              {offline ? (
                <p className="text-danger">{offline}</p>
              ) : hold ? (
                <p className="text-ink">
                  {holdText(hold.reason, ai.provider, isAdmin)}{" "}
                  {needsSettings && isAdmin ? (
                    <Link href="/settings?section=ai" className={linkClass}>
                      Open Settings
                    </Link>
                  ) : null}
                </p>
              ) : (
                <p>You can keep working. If you close HireSorted, the rest waits, and goes on when someone from your company opens it again.</p>
              )}
            </div>
            {hold ? (
              <Button variant="secondary" size="sm" className="shrink-0 self-start" onClick={tryNow}>
                Try again now
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
      {failed ? (
        <section aria-label="CVs that weren’t read" className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 md:p-5">
          <p className="flex gap-3 text-[15px]">
            <AlertIcon className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
            <span>
              {failed === 1 ? "1 person’s CV couldn’t be read." : `${failed} people’s CVs couldn’t be read.`} Open{" "}
              {failed === 1 ? "them" : "each one"} to see why.
            </span>
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0 self-start"
            busy={retrying}
            busyLabel="Trying again…"
            onClick={() => {
              setRetrying(true);
              void retry().finally(() => setRetrying(false));
            }}
          >
            Try again
          </Button>
        </section>
      ) : null}
    </>
  );
}
