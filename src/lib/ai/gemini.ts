import "server-only";

import { GoogleGenAI } from "@google/genai";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company } from "./company";

// Gemini, by Google. The model and its price, checked on 1 January 2027:
// https://aistudio.google.com/docs/pricing

const MODEL = "gemini-3.5-flash-lite";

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
  // The free plan's limit for one day. They don't say how long to wait.
  const daily = problem.problem === "limit" && /quota_exceeded|per ?day/i.test(JSON.stringify(body ?? "") + String((error as Error | null)?.message));
  return daily && !problem.seconds ? new AiError("limit", problem.status, 3600) : problem;
};

export const gemini: Company = {
  model: MODEL,
  // Google doesn't publish the limits of its free plan, so it's one at a time.
  together: 1,

  async checkKey(key) {
    try {
      await open(key, CHECK_MS).models.get({ model: MODEL });
    } catch (error) {
      throw problemOf(error);
    }
  },

  async read(key, { instructions, cv, ask, form }) {
    const file =
      "text" in cv
        ? ({ type: "text", text: cv.text } as const)
        : cv.type === "application/pdf"
          ? ({ type: "document", data: cv.base64, mime_type: cv.type } as const)
          : ({ type: "image", data: cv.base64, mime_type: cv.type } as const);
    try {
      const answer = await open(key, READ_MS).interactions.create(
        {
          model: MODEL,
          system_instruction: instructions,
          input: [file, { type: "text", text: ask }],
          response_format: { type: "text", mime_type: "application/json", schema: form },
          generation_config: { thinking_level: "minimal", max_output_tokens: MOST_TOKENS },
          // They don't keep the CV to look at later.
          store: false,
          // Going on by itself would send the CV, and pay for it, again.
          automatic_continuation: false,
        },
        { timeout: READ_MS, maxRetries: 0 },
      );
      if (answer.status === "incomplete" || answer.status === "requires_continuation") throw new AiError("long");
      if (answer.status !== "completed") throw new AiError(/safety|prohibited|blocked|recitation/i.test(JSON.stringify(answer.errors ?? "")) ? "refused" : "answer");
      return fromJson(answer.output_text);
    } catch (error) {
      throw problemOf(error);
    }
  },
};
