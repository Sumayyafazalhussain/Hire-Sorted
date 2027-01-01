// The choices of a filter, made from what the CVs say. People write the same
// thing in different ways, so "ReactJS" and "React.js" are one choice.

export type Choice = { key: string; label: string; count: number };

export const sameCity = (city: string) => city.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

/** "Node.js", "NodeJS" and "node js" are the same. "C", "C++" and "C#" aren't. */
export function sameSkill(skill: string): string {
  const bare = skill.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, "");
  return bare.replace(/(?<=..)js$/, "") || skill.trim().toLowerCase();
}

/** One choice for each different value, from A to Z. `count` is how many people have it. */
export function choicesOf(people: string[][], keyOf: (value: string) => string): Choice[] {
  const found = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const values of people) {
    const theirs = new Set<string>();
    for (const value of values) {
      const key = keyOf(value);
      const choice = found.get(key) ?? { count: 0, spellings: new Map<string, number>() };
      found.set(key, choice);
      choice.spellings.set(value, (choice.spellings.get(value) ?? 0) + 1);
      if (!theirs.has(key)) choice.count++;
      theirs.add(key);
    }
  }
  return [...found]
    .map(([key, { count, spellings }]) => {
      // The way most people write it.
      const [label] = [...spellings].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      return { key, label, count };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }));
}
