import "server-only";

import OpenAI from "openai";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company, type Question } from "./company";

// OpenAI. The models and their prices, checked on 1 January 2027:
// https://developers.openai.com/api/docs/models/gpt-6-luna
// https://developers.openai.com/api/docs/models/gpt-6.1-terra

const MODELS = { read: "gpt-6-luna", judge: "gpt-6.1-terra" } as const;

/** Everything is set here, so nothing on the computer can send a CV or a key anywhere else. */
const open = (key: string, timeout: number) =>
  new OpenAI({ apiKey: key, organization: null, project: null, baseURL: "https://api.openai.com/v1", maxRetries: 0, timeout, logLevel: "off" });

/** They use the same number for "too fast" and "no credit left". */
const NO_CREDIT = /^(?:credit_balance_exhausted|insufficient_quota|billing_not_active|billing_hard_limit_reached|.*_spend_limit_exceeded|organization_usage_limit_exceeded)$/;

function ownProblem(code: unknown): AiProblem | undefined {
  return typeof code === "string" && NO_CREDIT.test(code) ? "credit" : undefined;
}

const problemOf = (error: unknown) => {
  const { code, type } = (error ?? {}) as { code?: unknown; type?: unknown };
  return asAiError(error, () => ownProblem(code) ?? ownProblem(type));
};

export const openai: Company = {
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
        ? ({ type: "input_text", text: given.text } as const)
        : given.type === "application/pdf"
          ? // Never the file's own name, which often has the person's name in it.
            ({ type: "input_file", filename: "cv.pdf", file_data: `data:${given.type};base64,${given.base64}` } as const)
          : ({ type: "input_image", image_url: `data:${given.type};base64,${given.base64}`, detail: "high" } as const);
    try {
      const answer = await open(key, most).responses.create({
        model: MODELS[work],
        instructions,
        input: [{ role: "user", content: [...(cv ? [file(cv)] : []), { type: "input_text", text: ask }] }],
        text: { format: { type: "json_schema", name: "form", schema: form, strict: true } },
        // Copying details needs little thinking. Checking requirements needs more.
        reasoning: { effort: work === "read" ? "low" : "medium" },
        max_output_tokens: MOST_TOKENS,
        // They don't keep the CV to look at later.
        store: false,
      });
      const parts = answer.output.flatMap((item) => (item.type === "message" ? item.content : []));
      if (parts.some((part) => part.type === "refusal") || answer.incomplete_details?.reason === "content_filter") throw new AiError("refused");
      if (answer.status === "incomplete") throw new AiError("long");
      if (answer.status === "failed") throw new AiError(ownProblem(answer.error?.code) ?? (answer.error?.code === "rate_limit_exceeded" ? "limit" : "down"));
      if (answer.status !== "completed") throw new AiError("answer");
      return fromJson(parts.map((part) => (part.type === "output_text" ? part.text : "")).join(""));
    } catch (error) {
      throw problemOf(error);
    }
  },
};
