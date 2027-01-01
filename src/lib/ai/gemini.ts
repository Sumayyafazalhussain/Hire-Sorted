import "server-only";

import { GoogleGenAI } from "@google/genai";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company, type Question } from "./company";

// Gemini, by Google. The models and their prices, checked on 1 January 2027:
// https://aistudio.google.com/docs/pricing

const MODELS = { read: "gemini-3.5-flash-lite", judge: "gemini-3.8-flash" } as const;

/** Everything is set here, so nothing on the computer can send a CV or a key anywhere else. */
const open = (key: string, timeout: number) =>
  new GoogleGenAI({
    apiKey: key,
    vertexai: false,
    apiVersion: "v1beta",
    httpOptions: { baseUrl: "https://generativelanguage.googleapis.com", timeout, retryOptions: { attempts: 1 } },
  });

/** Google writes a code like "quota_exceeded" in the answer, and some wrong keys come as a "wrong request". */
function ownProblem(status: number | undefined, message: string): AiProblem | undefined {
  if (/API_KEY_INVALID|API key (?:not valid|expired|was reported as leaked)|API key not found/i.test(message)) return "key";
  if (/payment_required|billing (?:account|is)|prepay|credits? (?:is|are|has|have) /i.test(message) && status !== 400) return "credit";
  if (status === 400 && /FAILED_PRECONDITION|location is not supported/i.test(message)) return "access";
}

const problemOf = (error: unknown) => {
  const { error: body } = (error ?? {}) as { error?: unknown };
  const problem = asAiError(error, (status, message) => ownProblem(status, `${message} ${body ? JSON.stringify(body).slice(0, 2000) : ""}`));
  if (problem.problem !== "limit") return problem;
  const words = JSON.stringify(body ?? "") + String((error as Error | null)?.message);
  // The free plan's limit for one day. Each model has its own.
  if (/per ?day|\bdaily\b/i.test(words) && !(problem.seconds && problem.seconds > 3600)) return new AiError("limit", problem.status, untilTheirMidnight(new Date()));
  // Some limit, and they don't say which one or how long to wait.
  return /quota_exceeded/i.test(words) && !problem.seconds ? new AiError("limit", problem.status, 3600) : problem;
};

/**
 * The seconds until the daily limit starts again: midnight in California,
 * which is 12:00 or 13:00 in Pakistan. https://aistudio.google.com/docs/rate-limits
 */
export function untilTheirMidnight(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  // A few minutes later, so their clock and ours don't have to agree.
  return 86_400 - (read("hour") * 3600 + read("minute") * 60 + read("second")) + 180;
}

export const gemini: Company = {
  models: MODELS,
  // Google doesn't publish the limits of its free plan, so it's one at a time.
  together: 1,

  async checkKey(key) {
    try {
      const { models } = open(key, CHECK_MS);
      await Promise.all(Object.values(MODELS).map((model) => models.get({ model })));
    } catch (error) {
      throw problemOf(error);
    }
  },

  async ask(key, work, { instructions, cv, ask, form }, most = READ_MS) {
    const file = (given: NonNullable<Question["cv"]>) =>
      "text" in given
        ? ({ type: "text", text: given.text } as const)
        : given.type === "application/pdf"
          ? ({ type: "document", data: given.base64, mime_type: given.type } as const)
          : ({ type: "image", data: given.base64, mime_type: given.type } as const);
    try {
      const answer = await open(key, most).interactions.create(
        {
          model: MODELS[work],
          system_instruction: instructions,
          input: [...(cv ? [file(cv)] : []), { type: "text", text: ask }],
          response_format: { type: "text", mime_type: "application/json", schema: form },
          // Copying details needs little thinking. Checking requirements needs more.
          generation_config: { thinking_level: work === "read" ? "minimal" : "medium", max_output_tokens: MOST_TOKENS },
          // They don't keep the CV to look at later.
          store: false,
          // Going on by itself would send the CV, and pay for it, again.
          automatic_continuation: false,
        },
        { timeout: most, maxRetries: 0 },
      );
      if (answer.status === "incomplete" || answer.status === "requires_continuation") throw new AiError("long");
      if (answer.status !== "completed") throw new AiError(/safety|prohibited|blocked|recitation/i.test(JSON.stringify(answer.errors ?? "")) ? "refused" : "answer");
      return fromJson(answer.output_text);
    } catch (error) {
      throw problemOf(error);
    }
  },
};
