// What kind of requirement HR wrote. It's decided here, with our own word
// lists, so it's the same for everyone and free. The AI isn't asked.

/**
 *   cv         the AI checks it against each CV
 *   interview  a CV can't prove it, such as spoken English. It shows "Check in
 *              interview" and doesn't change the score
 *   private    about age, gender, religion, marital status or a photo. HR gets
 *              a warning. It's never sent to the AI and never counts
 */
export type RequirementCheck = "cv" | "interview" | "private";

const W = "(?<![\\p{L}\\d])";
const E = "(?![\\p{L}\\d])";
const word = (list: string) => new RegExp(`${W}(?:${list})${E}`, "iu");

const PRIVATE: [about: string, find: RegExp, except?: RegExp][] = [
  // "Teaching children aged 5 to 10" is about the children.
  ["age", word("ages?|aged|date of birth|dob|umar|umr|عمر"), /\bage[ -]?groups?\b|\baged[ -]care\b|\b(?:child(?:ren)?|kids|students?|pupils|patients?|learners|clients|residents)\b/i],
  ["age", /\b(?:under|over|below|above|max(?:imum)?|min(?:imum)?|up to|(?:not )?(?:more|less|older|younger) than)\s+\d{2}\s*(?:years?|yrs?)?\s*(?:old|of age)\b/i],
  ["age", /\b\d{2}\s*(?:years?|yrs?)[ -]old\b|\b(?:older|younger) than\b|\b(?:young|youthful)\b/i, /\b(?:child(?:ren)?|kids|students?|pupils|learners|people['’]?s?|adults?|offenders?)\b/i],
  // "Under 30" is an age. "Over 10 years" is experience.
  ["age", /^\W*(?:under|below|max(?:imum)?|up to)\s+(?:1[89]|[2-6]\d)\s*(?:years?|yrs?)?\W*$/i],
  ["gender", word("gender|sex|males?|females?|m[ae]n only|wom[ae]n|lad(?:y|ies)|gentlem[ae]n|boys?|girls?|mard|aurat|khawateen|larka|larki|مرد|خواتین|عورت"), /\b(?:wom[ae]n['’]?s? (?:health|wear|clothing|fashion|shelter|rights)|gender (?:studies|equality|mainstreaming|based)|(?:ladies|girls|boys)['’]? (?:wear|clothing|fashion|school|college))\b/i],
  ["religion", word("religions?|religious (?:belief|background|affiliation)s?|sect|muslims?|non-?muslims?|christians?|hindus?|sikhs?|shia|sunni|ahmadis?|مذہب|مسلمان")],
  ["marital status", word("marital(?: status)?|married|unmarried|divorced|widow(?:ed|er)?|spouse|شادی شدہ")],
  ["marital status", /^\W*(?:must be |should be |only )?singles?(?: only| status| preferred)?\W*$|\bsingle (?:person|candidate|male|female|status)\b/i],
  // "Photo editing" is a skill. "Recent photo" isn't.
  ["a photo", word("photos?|photographs?|pictures?|headshots?|تصویر"), /edit|retouch|product|shoot|stud(?:y|io)|stock|camera|print|manipulat|librar|manag|composit|restor|process/i],
];

/** What a private requirement is about, such as "age". Null for any other. */
export function privateTopic(label: string): string | null {
  const text = label.normalize("NFKC");
  return PRIVATE.find(([, find, except]) => find.test(text) && !except?.test(text))?.[0] ?? null;
}

const LANGUAGE = "english|urdu|punjabi|pashto|sindhi|balochi|arabic|chinese|mandarin|german|french|turkish|hindi|spanish";
/** A CV can prove these: a certificate, a degree or work. */
const ON_PAPER = /\b(?:ielts|toefl|pte|cefr|[abc][12]|certificat\w*|certified|degree|teach\w*|tutor\w*|literature|ba|ma|writ(?:ing|er|ten)|translat\w*|protocols?|data|satellite|mass|corporate|tele\w*|radio|unified|wireless|serial|voip|digital|marketing|engineering|networks?|systems?|design\w*)\b/i;
/** Nobody can hear this on paper, whatever else the line says. */
const SPOKEN = new RegExp(`\\b(?:spoken|speak(?:s|ing)?|fluen(?:t|cy|tly)|accent)\\b.*\\b(?:${LANGUAGE})\\b|\\b(?:${LANGUAGE})\\b.*\\b(?:spoken|speaking|fluen(?:t|cy|tly)|accent)\\b`, "i");
const CERTIFIED = /\b(?:ielts|toefl|pte|cefr|certificat\w*|certified|degree)\b/i;
const INTERVIEW: RegExp[] = [
  new RegExp(`\\b(?:spoken|speak(?:s|ing)?|verbal|oral|fluent|fluency|conversational|good|strong|excellent|clear)\\b.*\\b(?:${LANGUAGE})\\b`, "i"),
  new RegExp(`\\b(?:${LANGUAGE})\\b.*\\b(?:spoken|speaking|fluen\\w*|conversation\\w*|communication|accent)\\b`, "i"),
  new RegExp(`^\\W*(?:${LANGUAGE})(?: (?:language|skills?))?\\W*$`, "i"),
  /\bcommunicat(?:ion|ions|or|e|ive)\b/i,
  /\bteam ?-?work\b|\bteam ?-?player\b|\bwork(?:s|ing)? (?:well )?(?:in|with|as part of) (?:a |the )?team\b|\bcollaborative\b/i,
  /\b(?:inter-?personal|problem[ -]?solv(?:ing|er)|time[ -]?management|critical thinking|decision[ -]?making)\b/i,
  /\b(?:people|soft|listening|social|negotiation|persuasion|organi[sz]ational|presentation|leadership) (?:skills?|abilit(?:y|ies))\b/i,
  /\b(?:positive|good|right|can-do|professional|friendly|winning) (?:attitude|personality|manners?|behaviou?r)\b|\b(?:attitude|personality|punctual\w*|hone?st\w*|integrity|reliab(?:le|ility) person|trustworth\w*|polite\w*|patience|confiden(?:t|ce)|motivat(?:ed|ion)|self-?starter|enthusias\w*|passion\w*|proactive|hard-?working|hard worker|work ethics?|adaptab\w*|flexib(?:le|ility)|creativ(?:e|ity) (?:thinking|mind\w*|person)|attention to detail|detail-?oriented|(?:quick|fast) learner|eager(?:ness)? to learn|willing(?:ness)?|sense of (?:humou?r|responsibility))\b/i,
  /\b(?:work|working|perform|calm)\b.*\bunder pressure\b|\bhandle (?:stress|pressure)\b|\bmulti-?task\w*\b/i,
  /\b(?:available|availability|join(?:ing)?)\b.*\b(?:immediate(?:ly)?|now|asap|at once)\b|\bimmediate(?:ly)? (?:available|joiner|joining)\b|\b(?:night|evening|rotating) shifts?\b.*\b(?:ok|available|possible)\b/i,
];

/** How a requirement is checked. */
export function checkOf(label: string): RequirementCheck {
  if (privateTopic(label)) return "private";
  const text = label.normalize("NFKC");
  if (SPOKEN.test(text) && !CERTIFIED.test(text)) return "interview";
  return INTERVIEW.some((find) => find.test(text)) && !ON_PAPER.test(text) ? "interview" : "cv";
}

/** The warning next to a private requirement. */
export const privateWarning = (topic: string) =>
  `This is about ${topic}. HireSorted doesn’t check it and never sends it to the AI, and it doesn’t count for the score. Choosing people by this can be against the law, so it’s better to remove it.`;
