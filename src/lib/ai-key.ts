import "server-only";

import { io } from "next/cache";
import { cache } from "react";
import type { AiProviderId } from "@/lib/ai-providers";
import type { HoldReason } from "@/lib/ai/readings";
import { createClient } from "@/lib/supabase/server";

/** The company's AI key, as everyone in the workspace may see it: never the key itself. */
export type AiKeyStart = {
  provider: AiProviderId;
  /** How it starts and its last 4 characters. */
  keyStart: string;
  keyEnd: string;
  addedAt: string;
  /** Why CVs are waiting right now, if that's because of the key or the company. */
  hold: HoldReason | null;
  /** The same for scoring. */
  scoreHold: HoldReason | null;
};

type Row = {
  provider: AiProviderId;
  key_start: string;
  key_last4: string;
  added_at: string;
  held_for: HoldReason | null;
  held_until: string | null;
  score_held_for: HoldReason | null;
  score_held_until: string | null;
};

const waits = (until: string | null) => until !== null && (until === "infinity" || Date.parse(until) > Date.now());

/** Read with the signed-in person's own pass. Call requireWorkspace() first. */
export const getAiKey = cache(async (workspaceId: string): Promise<AiKeyStart | null> => {
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_keys")
    .select("provider, key_start, key_last4, added_at, held_for, held_until, score_held_for, score_held_until")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw new Error("Couldn't load your AI settings. Refresh the page to try again.");
  if (!data) return null;
  const row = data as Row;
  return {
    provider: row.provider,
    keyStart: row.key_start,
    keyEnd: row.key_last4,
    addedAt: row.added_at,
    hold: waits(row.held_until) ? row.held_for : null,
    scoreHold: waits(row.score_held_until) ? row.score_held_for : null,
  };
});
