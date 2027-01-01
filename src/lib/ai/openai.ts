import "server-only";

import OpenAI from "openai";
import { asAiError, AiError, CHECK_MS, fromJson, MOST_TOKENS, READ_MS, type AiProblem, type Company } from "./company";

// OpenAI. The model and its price, checked on 1 January 2027:
// https://developers.openai.com/api/docs/models/gpt-6-luna

const MODEL = "gpt-6-luna";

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
        ? ({ type: "input_text", text: cv.text } as const)
        : cv.type === "application/pdf"
          ? // Never the file's own name, which often has the person's name in it.
            ({ type: "input_file", filename: "cv.pdf", file_data: `data:${cv.type};base64,${cv.base64}` } as const)
          : ({ type: "input_image", image_url: `data:${cv.type};base64,${cv.base64}`, detail: "high" } as const);
    try {
      const answer = await open(key, READ_MS).responses.create({
        model: MODEL,
        instructions,
        input: [{ role: "user", content: [file, { type: "input_text", text: ask }] }],
        text: { format: { type: "json_schema", name: "cv", schema: form, strict: true } },
        reasoning: { effort: "low" },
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
