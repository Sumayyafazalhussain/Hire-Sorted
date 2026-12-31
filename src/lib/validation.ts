/** A person's name, as typed at sign up. */
export function checkFullName(value: string): string | undefined {
  const name = value.trim();
  if (!name) return "Enter your full name.";
  if (name.length > 100) return "Use 100 characters or fewer.";
}

export function checkEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter an email address like name@company.com.";
  }
}

// ---------------------------------------------------------------------------
// New passwords
//
// The one place for the rules. The pages use them for the live ticks and the
// server checks them again. Supabase has the same rules, set in its dashboard
// under Authentication, so change both together.
//
// They are for new passwords only. Never check them when someone logs in or
// types their current password: people with older passwords must still get in.
// ---------------------------------------------------------------------------

/** Exactly the characters Supabase counts as special. A space or £ doesn't count. */
export const SPECIAL_CHARACTERS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

const MIN_CHARACTERS = 10;
// Supabase measures the longest password in bytes. A letter from A to Z is
// one byte, while an Urdu letter or an emoji is more.
const MAX_BYTES = 72;

export const passwordRules = [
  // [...p] counts characters the way Supabase does.
  { id: "length", label: "At least 10 characters", test: (p: string) => [...p].length >= MIN_CHARACTERS },
  { id: "upper", label: "An uppercase letter (A to Z)", test: (p: string) => /[A-Z]/.test(p) },
  { id: "lower", label: "A lowercase letter (a to z)", test: (p: string) => /[a-z]/.test(p) },
  { id: "number", label: "A number", test: (p: string) => /[0-9]/.test(p) },
  {
    id: "special",
    label: "A special character, such as ! @ # $",
    test: (p: string) => [...p].some((c) => SPECIAL_CHARACTERS.includes(c)),
  },
] as const;

export const PASSWORD_RULES_ERROR = "Choose a password that meets all five rules.";

/** What's wrong with a new password, or nothing if it's fine. */
export function checkNewPassword(password: string): string | undefined {
  if (!passwordRules.every((rule) => rule.test(password))) return PASSWORD_RULES_ERROR;
  if (new TextEncoder().encode(password).length > MAX_BYTES) {
    return "This password is too long. Use 72 characters or fewer.";
  }
}

/** What's wrong with the second box, where the new password is typed again. */
export function checkConfirmation(password: string, confirm: string): string | undefined {
  if (!confirm) return "Type your password again.";
  if (confirm !== password) return "The passwords don’t match. Type the same password in both boxes.";
}
