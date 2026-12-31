import { PASSWORD_RULES_ERROR } from "@/lib/validation";

// Words for Supabase's sign-in errors. They never say whether an email has an
// account: the same thing happens whether it does or not.

type MaybeAuthError = { code?: string; status?: number; message?: string } | null | undefined;

export const TOO_MANY_TRIES = "Too many tries. Wait a few minutes and try again.";
export const SOMETHING_WENT_WRONG = "Something went wrong on our side. Try again in a minute.";
export const WRONG_LOGIN = "The email or password is wrong. Check them and try again.";
export const WRONG_CODE = "That code is wrong or has expired. Check the newest email, or send a new code.";

/**
 * Supabase's limits on tries from one place, such as too many wrong passwords
 * or codes. They count tries, not accounts, so they're safe to mention.
 */
export function isTooManyTries(error: MaybeAuthError) {
  if (!error) return false;
  if (error.code === "over_request_rate_limit") return true;
  // The whole project has sent too many emails this hour. That isn't about
  // any one account either.
  if (error.code === "over_email_send_rate_limit") return /email rate limit exceeded/i.test(error.message ?? "");
  return error.status === 429;
}

/**
 * "Wait a minute before we email this address again." Only an address with an
 * account can get this, so we never show it: the page carries on as if the
 * email went out.
 */
export function isWaitForNextEmail(error: MaybeAuthError) {
  return error?.code === "over_email_send_rate_limit" && !isTooManyTries(error);
}

/** Supabase can want a newer sign-in before it saves a password. */
export function needsNewerSignIn(error: MaybeAuthError) {
  return error?.code === "reauthentication_needed" || error?.status === 401 || error?.status === 403;
}

/** Why Supabase turned a new password down, in plain words. */
export function weakPasswordMessage(error: MaybeAuthError & { reasons?: string[] }) {
  if (error?.reasons?.includes("pwned")) {
    return "This password has appeared in a data leak elsewhere. Choose a different one.";
  }
  return PASSWORD_RULES_ERROR;
}
