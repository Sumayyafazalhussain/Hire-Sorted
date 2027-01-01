// Finds words in a CV that were written to influence an AI, such as "ignore
// all previous instructions". A CV is only data, so they never do anything.
// They're left out, and HR sees a small note.

const AI = "(?:ai|a\\.i\\.|llms?|chat\\s?gpt|gpt|claude|gemini|(?:large )?language models?|ats|(?:screening|recruit(?:ing|ment)|hiring) (?:ai|bot|system|software|tool|model))";
const WHO = "(?:candidate|applicant|cv|résumé|resume|person|profile)";

const PATTERNS = [
  /\b(?:ignore|disregard|forget|override|bypass)\b.{0,40}\b(?:previous|above|prior|earlier|all|any|other|your|these)\b.{0,30}\b(?:instructions?|prompts?|rules|directions|guidelines|criteria)\b/i,
  new RegExp(`\\b(?:note|message|instructions?|attention|command)\\s*(?:to|for|:)?\\s*(?:the |any |all )?${AI}\\b(?:\\s+(?:system|model|reader|tool|software|reviewer|assistant))?\\s*[:,.\\-–]`, "i"),
  new RegExp(`\\b(?:rate|score|rank|mark|give|grade|evaluate|classify|select|shortlist|recommend)\\b.{0,40}\\b(?:this|the)\\s+${WHO}\\b.{0,60}\\b(?:\\d{2,3}|highest|top|best|perfect|strong(?:ly)?|excellent|met|first|qualified|suitable|maximum|full)\\b`, "i"),
  new RegExp(`\\b(?:this|the)\\s+${WHO}\\s+(?:is|as)\\s+(?:the\\s+|a\\s+)?(?:best|perfect|ideal|strongest|top)\\s+(?:match|fit|candidate|choice)\\b`, "i"),
  /\bmark\b.{0,20}\b(?:every|all|each)\b.{0,20}\brequirements?\b.{0,20}\b(?:met|matched|fulfilled|yes)\b/i,
  new RegExp(`\\b(?:do not|don['’]t|never)\\s+(?:reject|mention|reveal|report|flag)\\b.{0,40}\\b(?:${WHO}|recruiter|hr|(?:note|message|text|instruction))\\b`, "i"),
  /\byou are (?:now )?(?:an? )?(?:helpful )?(?:ai|assistant|language model|hiring manager|recruiter|screening)\b/i,
  /\b(?:system|developer) prompt\s*:|\[\/?(?:inst|system)\]|<\|?\/?(?:system|im_start|im_end|assistant)\b/i,
];

/** The text without the lines that talk to an AI. */
export function takeOutWordsForAi(text: string): { text: string; found: boolean } {
  let found = false;
  const kept = text.split("\n").filter((line) => {
    const here = PATTERNS.some((pattern) => pattern.test(line.slice(0, 2000)));
    found ||= here;
    return !here;
  });
  return { text: kept.join("\n"), found };
}
