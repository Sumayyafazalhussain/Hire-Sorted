import "server-only";

import type { AiProviderId } from "@/lib/ai-providers";
import { claude } from "./claude";
import type { Company } from "./company";
import { gemini } from "./gemini";
import { openai } from "./openai";

// The AI companies, by the name that's saved with the key. To add one, write
// a file like the others and put it here and in lib/ai-providers.ts.
export const companies: Record<AiProviderId, Company> = { anthropic: claude, openai, google: gemini };
