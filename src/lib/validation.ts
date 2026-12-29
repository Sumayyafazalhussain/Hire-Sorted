export function checkEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter an email address like name@company.com.";
  }
}

export const passwordRules = [
  { id: "length", label: "At least 10 characters", test: (p: string) => p.length >= 10 },
  {
    id: "mix",
    label: "At least one letter and one number",
    test: (p: string) => /[A-Za-z]/.test(p) && /\d/.test(p),
  },
] as const;

export function passwordIsStrong(password: string) {
  return passwordRules.every((rule) => rule.test(password));
}
