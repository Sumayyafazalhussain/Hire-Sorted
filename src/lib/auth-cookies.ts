// Names of the small cookies the sign-in pages use. They are httpOnly, so the
// page's own code can't read them: only the server can.

/**
 * The sign-up waiting for its 6-digit code: the email and name typed in this
 * browser, kept out of the address bar. Never a password. Lasts an hour.
 */
export const SIGNUP_COOKIE = "hs_signup";

export type PendingSignup = {
  email: string;
  /** Missing when the person came from the log in page. The code page asks for it. */
  name?: string;
};

export function writePendingSignup(signup: PendingSignup): string {
  return JSON.stringify(signup);
}

export function readPendingSignup(value: string | undefined): PendingSignup | null {
  if (!value) return null;
  try {
    const { email, name } = JSON.parse(value) as { email?: unknown; name?: unknown };
    if (typeof email !== "string" || !email) return null;
    return { email, name: typeof name === "string" && name ? name : undefined };
  } catch {
    return null;
  }
}

/** Set once a reset link has been checked, so a turned-down password can be tried again. */
export const RECOVERY_COOKIE = "hs_recovery";
