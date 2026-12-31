import type { RequirementKind } from "@/lib/fake-data";

// The rules for a job, in one place. The form uses them to help while typing
// and the server checks them again. They match the limits in the database, so
// the form never accepts a job that the database refuses.

export const JOB_LIMITS = {
  title: 200,
  code: 20,
  city: 100,
  description: 20_000,
  requirement: 200,
  years: 50,
  must: 20,
  nice: 20,
} as const;

/** A job that passed the checks, ready to save. */
export type JobValues = {
  title: string;
  code: string;
  city: string;
  min: number;
  max: number;
  description: string;
  /** Must-haves first, then nice-to-haves, in the order to show. */
  requirements: { id: string; label: string; kind: RequirementKind }[];
};

export type JobField = "title" | "code" | "city" | "years" | "description" | "must" | "nice";
export type JobErrors = Partial<Record<JobField, string>>;

export const CODE_TAKEN = "Another job already uses this code. Choose a different one.";

// The database can't store the empty character, so it never gets that far.
const clean = (value: unknown) => (typeof value === "string" ? value.replaceAll("\0", "").trim() : "");
// Counts characters the way the database does: an emoji is one, not two.
const length = (value: string) => [...value].length;
const tooLong = (max: number) => `Use ${max.toLocaleString("en-GB")} characters or fewer.`;
const isWholeNumber = (value: string) => /^\d{1,9}$/.test(value);

/** What's wrong with one requirement, or nothing if it's fine. */
export function checkRequirement(label: string): string | undefined {
  if (length(label) > JOB_LIMITS.requirement) return tooLong(JOB_LIMITS.requirement);
}

/** What's wrong with adding one more to a list that has `count` already. */
export function checkRoomFor(kind: RequirementKind, count: number): string | undefined {
  if (count < JOB_LIMITS[kind]) return undefined;
  return `You can add up to ${JOB_LIMITS[kind]}. Remove one to add another.`;
}

function checkList(value: unknown, kind: RequirementKind) {
  const list: unknown[] = Array.isArray(value) ? value : [];
  if (list.length > JOB_LIMITS[kind]) {
    return { items: [], error: `Use ${JOB_LIMITS[kind]} or fewer. Remove some to save.` };
  }
  const items = list.map((entry) => {
    const item = (entry ?? {}) as { id?: unknown; label?: unknown };
    return { id: clean(item.id), label: clean(item.label), kind };
  });
  const seen = new Set<string>();
  for (const { label } of items) {
    if (!label) return { items, error: "One of these is empty. Remove it to save." };
    if (checkRequirement(label)) {
      return { items, error: `“${[...label].slice(0, 30).join("")}…” is too long. ${tooLong(JOB_LIMITS.requirement)}` };
    }
    const key = label.toLowerCase();
    if (seen.has(key)) return { items, error: `“${label}” is in the list twice. Remove one to save.` };
    seen.add(key);
  }
  return { items, error: undefined };
}

function checkYears(min: string, max: string): string | undefined {
  if (!min || !max) return "Enter the fewest and the most years of experience.";
  if (!isWholeNumber(min) || !isWholeNumber(max)) return "Enter the years as whole numbers, such as 2 and 4.";
  if (Number(min) > JOB_LIMITS.years || Number(max) > JOB_LIMITS.years) return `Use ${JOB_LIMITS.years} years or fewer.`;
  if (Number(max) < Number(min)) return "The most years can’t be less than the fewest.";
}

/** Checks every field. Gives back the tidied values, or what's wrong. */
export function checkJob(input: unknown): { values: JobValues; errors?: never } | { values?: never; errors: JobErrors } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = clean(raw.title);
  const code = clean(raw.code).toUpperCase();
  const city = clean(raw.city);
  const description = clean(raw.description);
  const min = clean(raw.min);
  const max = clean(raw.max);
  const must = checkList(raw.must, "must");
  const nice = checkList(raw.nice, "nice");

  const errors: JobErrors = {
    title: !title ? "Enter a job title." : length(title) > JOB_LIMITS.title ? tooLong(JOB_LIMITS.title) : undefined,
    code: !code
      ? "Enter a short code for applicants to put in the subject line."
      : length(code) > JOB_LIMITS.code
        ? tooLong(JOB_LIMITS.code)
        : undefined,
    city: !city ? "Enter the city, or Remote." : length(city) > JOB_LIMITS.city ? tooLong(JOB_LIMITS.city) : undefined,
    years: checkYears(min, max),
    description: !description
      ? "Write a short description."
      : length(description) > JOB_LIMITS.description
        ? tooLong(JOB_LIMITS.description)
        : undefined,
    must:
      must.error ?? (must.items.length ? undefined : "Add at least one must-have, so candidates can be ranked."),
    nice: nice.error,
  };
  if (Object.values(errors).some(Boolean)) return { errors };
  return {
    values: {
      title,
      code,
      city,
      min: Number(min),
      max: Number(max),
      description,
      requirements: [...must.items, ...nice.items],
    },
  };
}

// ---------------------------------------------------------------------------
// Job codes
// ---------------------------------------------------------------------------

/**
 * The next free code that starts with the same letters: MERN-03 when MERN-01
 * and MERN-02 are in use. It goes on from the highest number, so the code of
 * a deleted job isn't used again while newer ones exist.
 */
function nextCode(start: string, codesInUse: string[]) {
  const letters = [...start].slice(0, JOB_LIMITS.code - 6).join("") || "JOB";
  const taken = new Set(codesInUse);
  let number = 1;
  for (const code of codesInUse) {
    const digits = code.startsWith(`${letters}-`) ? code.slice(letters.length + 1) : "";
    if (/^\d{1,4}$/.test(digits)) number = Math.max(number, Number(digits) + 1);
  }
  const build = () => `${letters}-${String(number).padStart(2, "0")}`;
  while (taken.has(build())) number++;
  return build();
}

/** A short, free code from the title, such as GD-01 for Graphic Designer. */
export function suggestCode(title: string, codesInUse: string[]) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length >= 2
      ? words.slice(0, 3).map((w) => w[0]).join("")
      : (words[0] ?? "JOB").slice(0, 3);
  return nextCode(letters.toUpperCase().replace(/[^A-Z]/g, ""), codesInUse);
}

/** What to offer when a code is taken: MERN-02 for MERN-01. */
export function freeCodeLike(code: string, codesInUse: string[]) {
  return nextCode(code.replace(/-?\d+$/, ""), codesInUse);
}
