import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company } from "./company";

// Claude, by Anthropic. The model and its price, checked on 1 January 2027:
// https://platform.claude.com/docs/en/about-claude/pricing

const MODEL = "claude-haiku-5-5";

/** Everything is set here, so nothing on the computer can send a CV or a key anywhere else. */
const open = (key: string, timeout: number) =>
  new Anthropic({ apiKey: key, authToken: null, baseURL: "https://api.anthropic.com", maxRetries: 0, timeout, logLevel: "off" });

function ownProblem(status: number | undefined, message: string, code: unknown): AiProblem | undefined {
  if (code === "enforced_spend_limit_reached") return "credit";
  // These two come as a "wrong request".
  if (status === 400 && /credit balance is too low|reached your specified API usage limits/i.test(message)) return "credit";
}

const problemOf = (error: unknown) => asAiError(error, (status, message) => ownProblem(status, message, (error as { errorCode?: unknown }).errorCode));

export const claude: Company = {
  model: MODEL,
  together: 4,

  async checkKey(key) {
    try {
      await open(key, CHECK_MS).models.retrieve(MODEL);
    } catch (error) {
      throw problemOf(error);
    }
  },

  async read(key, { instructions, cv, ask, form }) {
    const file =
      "text" in cv
        ? ({ type: "text", text: cv.text } as const)
        : cv.type === "application/pdf"
          ? ({ type: "document", source: { type: "base64", media_type: cv.type, data: cv.base64 } } as const)
          : ({ type: "image", source: { type: "base64", media_type: cv.type, data: cv.base64 } } as const);
    try {
      const answer = await open(key, READ_MS).messages.create({
        model: MODEL,
        max_tokens: MOST_TOKENS,
        system: instructions,
        messages: [{ role: "user", content: [file, { type: "text", text: ask }] }],
        // Copying details needs little thinking.
        output_config: { effort: "low", format: { type: "json_schema", schema: form } },
      });
      if (answer.stop_reason === "refusal") throw new AiError("refused");
      if (answer.stop_reason === "max_tokens" || answer.stop_reason === "model_context_window_exceeded") throw new AiError("long");
      if (answer.stop_reason !== "end_turn") throw new AiError("answer");
      return fromJson(answer.content.map((part) => (part.type === "text" ? part.text : "")).join(""));
    } catch (error) {
      throw problemOf(error);
    }
  },
};
