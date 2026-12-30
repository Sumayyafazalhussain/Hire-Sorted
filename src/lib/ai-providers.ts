// The AI companies a workspace can use, with its own key. To offer another
// one, add it to this list: the Settings screen and the key checks use it.

export type AiProviderId = "openai" | "anthropic" | "google";

export type AiProvider = {
  id: AiProviderId;
  /** The name HR picks from, such as "Claude, by Anthropic". */
  label: string;
  /** Short name for messages, such as "Claude". */
  short: string;
  company: string;
  /** How this company's keys can begin, for spotting a key pasted under the wrong company. */
  prefixes: readonly string[];
  /** Where to create a key, in a sentence, and the page it is on. */
  howTo: string;
  keyPage: { label: string; href: string };
};

export const aiProviders: readonly AiProvider[] = [
  {
    id: "openai",
    label: "OpenAI",
    short: "OpenAI",
    company: "OpenAI",
    prefixes: ["sk-"],
    howTo: "Sign in to the OpenAI platform, open API keys and create a new secret key.",
    keyPage: { label: "platform.openai.com", href: "https://platform.openai.com/api-keys" },
  },
  {
    id: "anthropic",
    label: "Claude, by Anthropic",
    short: "Claude",
    company: "Anthropic",
    prefixes: ["sk-ant-"],
    howTo: "Sign in to the Claude Console, open API keys and create a key.",
    keyPage: { label: "platform.claude.com", href: "https://platform.claude.com/" },
  },
  {
    id: "google",
    label: "Gemini, by Google",
    short: "Gemini",
    company: "Google",
    // Older Google keys start with "AIza", newer ones with "AQ.".
    prefixes: ["AIza", "AQ."],
    howTo: "Sign in to Google AI Studio and choose Get API key.",
    keyPage: { label: "aistudio.google.com", href: "https://aistudio.google.com/apikey" },
  },
];

export function providerById(id: AiProviderId): AiProvider {
  return aiProviders.find((p) => p.id === id) ?? aiProviders[0];
}

/** The start of a key, as HR reads it on a choice: "sk-", or "AIza or AQ.". */
export function prefixList(provider: AiProvider) {
  return provider.prefixes.join(" or ");
}

/** The start this company's key begins with, if it begins with one of them. */
export function keyStart(provider: AiProvider, key: string): string | undefined {
  return provider.prefixes.find((prefix) => key.startsWith(prefix));
}

/** Which company a pasted key seems to come from, if any. */
export function guessProvider(key: string): AiProvider | undefined {
  // Claude keys also start with "sk-", so the longest start wins.
  const starts = aiProviders.flatMap((p) => p.prefixes.map((prefix) => ({ p, prefix })));
  return starts.sort((a, b) => b.prefix.length - a.prefix.length).find((s) => key.startsWith(s.prefix))?.p;
}

/** Checks a pasted key before it is tested. Returns what is wrong, in words HR can act on. */
export function checkAiKey(providerId: AiProviderId, raw: string): string | undefined {
  const provider = providerById(providerId);
  const key = raw.trim();
  if (!key) return `Paste your ${provider.company} API key.`;
  if (/\s/.test(key)) return "The key has a space or a line break in it. Copy it again in one piece.";
  if (provider.id === "anthropic" && key.startsWith("sk-ant-admin")) {
    return "This is an Admin key. Create a normal API key in the Claude Console instead.";
  }
  const guess = guessProvider(key);
  if (guess && guess.id !== provider.id) {
    return `This looks like a key from ${guess.company}. Choose ${guess.label} above, or paste your ${provider.company} key.`;
  }
  if (!keyStart(provider, key)) {
    const starts = provider.prefixes.map((prefix) => `“${prefix}”`).join(" or ");
    return `${provider.company} keys start with ${starts}. Check that you copied the whole key.`;
  }
  if (key.length < 30) return "This key is too short. Check that you copied the whole key.";
  return undefined;
}

/** How a saved key is shown: its start and its last 4 characters, never the rest. */
export function maskedKey(start: string, keyEnd: string) {
  return `${start}••••${keyEnd}`;
}
