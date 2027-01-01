import "server-only";

import type { AiProviderId } from "@/lib/ai-providers";
import { createClient } from "@/lib/supabase/server";
import { companies } from "./companies";
import { AiError } from "./company";
import { keyProblemText, type HoldReason } from "./readings";

const TOO_MANY = "That’s a lot of tests in a row. Wait 15 minutes, then try again.";

/**
 * Asks the AI company whether this key works with our model. That's free, and
 * nothing about anyone is sent. Gives back what's wrong in words for HR, or
 * null when the key works. 10 tests per person in 15 minutes, shared with the
 * inbox, so nobody can use HireSorted to try out stolen keys.
 */
export async function testAiKey(provider: AiProviderId, key: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: allowed, error } = await supabase.rpc("start_connection_test");
  if (error) throw new Error("The database refused to count this test.");
  if (!allowed) return TOO_MANY;
  try {
    await companies[provider].checkKey(key);
    return null;
  } catch (thrown) {
    const { problem, status } = thrown instanceof AiError ? thrown : new AiError("down");
    console.error(`AI: testing a key didn't work (${[provider, problem, status].filter(Boolean).join(", ")}).`);
    const known: (HoldReason | "slow")[] = ["key", "access", "credit", "limit", "down", "slow"];
    // They refuse a key they can't even read.
    return keyProblemText(known.find((one) => one === problem) ?? "key", provider);
  }
}
