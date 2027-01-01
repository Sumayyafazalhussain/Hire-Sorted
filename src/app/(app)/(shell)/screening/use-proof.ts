"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { InJob } from "@/lib/candidates";
import type { Job } from "@/lib/cv/experience";
import { askAi } from "@/lib/inbox-api";

/** The lines from someone's CV for each requirement, and the jobs of theirs that are relevant. */
export type Proof = { lines: Record<string, string | null>; relevant: Job[] };
export type ProofState = { proof?: Proof; error?: string };

/** Other results, other lines. */
const keyOf = (p: InJob) => `${p.id}:${p.checkedAt}:${p.results.join()}`;

/**
 * Loads the lines of whoever is open, and of the next one already, so moving
 * through the list doesn't wait. The lines stay until the page is left.
 */
export function useProof(people: (InJob | undefined)[]): { proofOf: (person: InJob) => ProofState; retry: (person: InJob) => void } {
  const [loaded, setLoaded] = useState<Record<string, ProofState>>({});
  const asked = useRef(new Set<string>());

  const load = useCallback(async (id: string, key: string) => {
    if (asked.current.has(key)) return;
    asked.current.add(key);
    const { lines, relevant, error } = await askAi<Proof>("proof", { id });
    const found = lines && relevant ? { proof: { lines, relevant } } : { error: error ?? "The lines from the CV couldn’t be loaded." };
    setLoaded((all) => ({ ...all, [key]: found }));
  }, []);

  const wanted = people.flatMap((p) => (p?.personId && p.checkedBefore ? [`${p.id} ${keyOf(p)}`] : [])).join("\n");
  useEffect(() => {
    for (const one of wanted.split("\n")) {
      const [id, key] = one.split(" ");
      if (id && key) void load(id, key);
    }
  }, [wanted, load]);

  return {
    proofOf: (person) => loaded[keyOf(person)] ?? {},
    retry: (person) => {
      const key = keyOf(person);
      asked.current.delete(key);
      setLoaded((all) => ({ ...all, [key]: {} }));
      void load(person.id, key);
    },
  };
}
