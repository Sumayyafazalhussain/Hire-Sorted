/** The first few skills of someone in the list. */
export function SkillList({ skills, words, none = "No skills read yet" }: { skills: string[]; words: string[]; none?: string }) {
  // Skills that match the search come first, so you can see why it matched.
  const matches = (skill: string) => words.some((w) => skill.toLowerCase().includes(w));
  const sorted = [...skills].sort((a, b) => Number(matches(b)) - Number(matches(a)));
  const extra = sorted.length - 4;
  if (sorted.length === 0) return <span className="text-sm text-muted">{none}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
      {sorted.slice(0, 4).map((skill) => (
        <li
          key={skill}
          className={`rounded-md border px-2 py-0.5 text-[13px] ${
            matches(skill) ? "border-ink font-bold text-ink" : "border-line text-ink-soft"
          }`}
        >
          {skill}
        </li>
      ))}
      {extra > 0 ? <li className="px-1 py-0.5 text-[13px] text-muted">and {extra} more</li> : null}
    </ul>
  );
}
