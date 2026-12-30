import type { EmailSource, EmailTemplate, TemplateKind } from "./fake-data";

/** The words in {braces} that are swapped for each candidate's details. */
export const placeholders = [
  { key: "first_name", label: "First name" },
  { key: "full_name", label: "Full name" },
  { key: "job_title", label: "Job title" },
  { key: "job_code", label: "Job code" },
  { key: "company", label: "Company" },
  { key: "your_name", label: "Your name" },
] as const;

export type PlaceholderKey = (typeof placeholders)[number]["key"];
export type EmailValues = Record<PlaceholderKey, string>;

const known = new Set<string>(placeholders.map((p) => p.key));

export function valuesFor(
  to: { name: string },
  job: { title: string; code: string } | undefined,
  company: string,
  yourName: string,
): EmailValues {
  return {
    first_name: to.name.split(/\s+/)[0] ?? to.name,
    full_name: to.name,
    job_title: job?.title ?? "the role",
    job_code: job?.code ?? "",
    company: company || "our company",
    your_name: yourName,
  };
}

/** Puts each candidate's details in place of the {placeholders}. */
export function fillIn(text: string, values: EmailValues) {
  return text.replace(/\{([a-z_]+)\}/g, (whole, key: string) =>
    known.has(key) ? values[key as PlaceholderKey] : whole,
  );
}

/** Any {word} that isn't one of the placeholders above, such as a typo. */
export function unknownPlaceholders(text: string) {
  const found = [...text.matchAll(/\{([^{}\s]*)\}/g)].map((m) => m[1]);
  return [...new Set(found.filter((key) => !known.has(key)))];
}

export function placeholderError(subject: string, body: string) {
  const unknown = unknownPlaceholders(`${subject} ${body}`);
  if (unknown.length === 0) return undefined;
  const list = unknown.map((k) => `{${k}}`).join(", ");
  return `${list} ${unknown.length === 1 ? "isn’t a placeholder" : "aren’t placeholders"}. Use the buttons above to add one, or remove the braces.`;
}

export const templateKindLabels: Record<TemplateKind, string> = {
  shortlisted: "For shortlisted candidates",
  rejected: "For candidates you reject",
  saved: "For candidates you save",
  other: "Other",
};

/** The template that fits a status best, for "Email these candidates". */
export function templateForStatus(templates: EmailTemplate[], status: string | null) {
  const kind = status === "shortlisted" || status === "rejected" || status === "saved" ? status : null;
  return kind ? templates.find((t) => t.kind === kind) : undefined;
}

export function sourceLabel(source: EmailSource, template?: EmailTemplate) {
  if (source === "ai") return "AI draft";
  if (source === "own") return "Written by you";
  return template?.name ?? "Template, since deleted";
}

/**
 * Pretend AI: turns a short request into a polite email that still uses the
 * placeholders, so each candidate gets their own name and job.
 */
export function writeEmailDraft(request: string) {
  let ask = request.trim().replace(/[.!]+$/, "");
  ask = ask.replace(/^(please\s+)?(ask(\s+them)?(\s+(for|about))?|request|find out)\s+/i, "");
  ask = ask.replace(/\btheir\b/gi, "your").replace(/\bthey\b/gi, "you");
  ask = ask.charAt(0).toLowerCase() + ask.slice(1);
  return {
    subject: "{job_title} at {company}: a quick question",
    body:
      "Dear {first_name},\n\n" +
      "Thank you for applying for the {job_title} role at {company}. " +
      `Before we decide on next steps, could you please tell us about ${ask}?\n\n` +
      "A short reply to this email is all we need.\n\n" +
      "Kind regards,\n{your_name}\n{company}",
  };
}
