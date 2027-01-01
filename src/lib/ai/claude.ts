import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company, type Question } from "./company";

// Claude, by Anthropic. The models and their prices, checked on 1 January 2027:
// https://platform.claude.com/docs/en/about-claude/pricing

const MODELS = { read: "claude-haiku-5-5", judge: "claude-sonnet-5-6" } as const;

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
  models: MODELS,
  together: 4,

  async checkKey(key) {
    try {
      const { models } = open(key, CHECK_MS);
      await Promise.all(Object.values(MODELS).map((model) => models.retrieve(model)));
    } catch (error) {
      throw problemOf(error);
    }
  },

  async ask(key, work, { instructions, cv, ask, form }, most = READ_MS) {
    const file = (given: NonNullable<Question["cv"]>) =>
      "text" in given
        ? ({ type: "text", text: given.text } as const)
        : given.type === "application/pdf"
          ? ({ type: "document", source: { type: "base64", media_type: given.type, data: given.base64 } } as const)
          : ({ type: "image", source: { type: "base64", media_type: given.type, data: given.base64 } } as const);
    try {
      const answer = await open(key, most).messages.create({
        model: MODELS[work],
        max_tokens: MOST_TOKENS,
        system: instructions,
        messages: [{ role: "user", content: [...(cv ? [file(cv)] : []), { type: "text", text: ask }] }],
        // Copying details needs little thinking. Checking requirements needs more.
        output_config: { effort: work === "read" ? "low" : "medium", format: { type: "json_schema", schema: form } },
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
