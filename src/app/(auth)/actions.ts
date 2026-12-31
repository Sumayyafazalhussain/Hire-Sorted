"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  isTooManyTries,
  isWaitForNextEmail,
  needsNewerSignIn,
  SOMETHING_WENT_WRONG,
  TOO_MANY_TRIES,
  weakPasswordMessage,
  WRONG_CODE,
  WRONG_LOGIN,
} from "@/lib/auth-messages";
import { hasPassword } from "@/lib/auth";
import {
  readPendingSignup,
  RECOVERY_COOKIE as RECOVERY,
  SIGNUP_COOKIE as SIGNUP,
  writePendingSignup,
} from "@/lib/auth-cookies";
import { createClient } from "@/lib/supabase/server";
import { checkConfirmation, checkEmail, checkFullName, checkNewPassword } from "@/lib/validation";

// Sign up, the 6-digit code, log in and passwords. These run on the server.
// Whatever the email, the answer reads the same, so nobody can use these
// pages to find out who has an account.

export type FormResult<Field extends string = string> = {
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
};

/** How long a sign-up waits for its code before the person starts again. */
const SIGNUP_MINUTES = 60;

/** How long a checked reset link can still be used to choose a password. */
const RECOVERY_MINUTES = 15;

const text = (value: unknown) => (typeof value === "string" ? value : "");

function cookieOptions(seconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: seconds,
  };
}

// ---------------------------------------------------------------------------
// Sign up and the 6-digit code
//
// Anyone can sign up with someone else's email, and Supabase keeps the first
// password it's given. So sign up never asks for one. The password and name
// are saved only after the code is accepted, by whoever typed it, and the
// database erases anything set before that.
// ---------------------------------------------------------------------------

/**
 * Supabase wants a password at sign up. This one is random, is never kept
 * and is erased when the code is accepted. The end meets the password rules.
 */
const throwawayPassword = () => `${randomBytes(32).toString("base64url")}aA1!`;

export async function signUp(input: { name: unknown; email: unknown }): Promise<FormResult<"name" | "email">> {
  const name = text(input?.name).trim();
  const email = text(input?.email).trim().toLowerCase();
  const fieldErrors = { name: checkFullName(name), email: checkEmail(email) };
  if (fieldErrors.name || fieldErrors.email) return { fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({ email, password: throwawayPassword() });

  if (error) {
    if (error.code === "email_address_invalid" || error.code === "validation_failed") {
      return { fieldErrors: { email: "Enter an email address like name@company.com." } };
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    // An address that already has an account carries on like a new one.
    if (!isWaitForNextEmail(error) && error.code !== "user_already_exists" && error.code !== "email_exists") {
      return { error: SOMETHING_WENT_WRONG };
    }
  }

  (await cookies()).set(SIGNUP, writePendingSignup({ email, name }), cookieOptions(SIGNUP_MINUTES * 60));
  redirect("/verify-email");
}

export type FinishSignupResult = FormResult<"code" | "name" | "password" | "confirm"> & {
  /** Too long since signing up: start again. */
  expired?: boolean;
  /** The code was accepted, but the password isn't saved yet. */
  confirmed?: boolean;
};

/**
 * The code, the name and the password, in this order: check what was typed,
 * check the code, save the password and name, then sign out every other
 * device. A password that breaks the rules never uses up the code.
 */
export async function verifyCode(input: {
  code: unknown;
  name: unknown;
  password: unknown;
  confirm: unknown;
}): Promise<FinishSignupResult> {
  const cookieStore = await cookies();
  const signup = readPendingSignup(cookieStore.get(SIGNUP)?.value);
  if (!signup) return { expired: true };

  const code = text(input?.code);
  const { choice, fieldErrors } = readFirstPassword(input, signup.name);
  const codeError = /^\d{6}$/.test(code) ? undefined : "Enter the 6 digits from the email.";
  if (codeError || fieldErrors) return { fieldErrors: { ...fieldErrors, code: codeError } };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: signup.email, token: code, type: "email" });
  if (error) {
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (error.code === "otp_expired" || error.code === "validation_failed" || error.status === 403) {
      return { fieldErrors: { code: WRONG_CODE } };
    }
    return { error: SOMETHING_WENT_WRONG };
  }

  // The person is signed in now, but no password works until this is saved.
  const problem = await saveFirstPassword(supabase, choice);
  if (problem) return { ...problem, confirmed: true };
  cookieStore.delete(SIGNUP);
  redirect("/create-workspace");
}

/**
 * Tries again when the code was accepted but saving the password failed.
 * Only for someone signed in who has no password yet. Anyone else changes
 * theirs in Settings, which asks for the current one.
 */
export async function chooseFirstPassword(input: {
  name: unknown;
  password: unknown;
  confirm: unknown;
}): Promise<FinishSignupResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  const cookieStore = await cookies();
  const signup = readPendingSignup(cookieStore.get(SIGNUP)?.value);
  const { choice, fieldErrors } = readFirstPassword(
    input,
    signup && signup.email === data.user.email ? signup.name : undefined,
  );
  if (fieldErrors) return { fieldErrors };

  let alreadySaved: boolean;
  try {
    alreadySaved = await hasPassword(supabase);
  } catch {
    return { error: SOMETHING_WENT_WRONG };
  }
  if (!alreadySaved) {
    const problem = await saveFirstPassword(supabase, choice);
    if (problem) return problem;
  }
  cookieStore.delete(SIGNUP);
  redirect("/create-workspace");
}

type FirstPassword = { name: string; password: string };

/** Checks the name and password sent by the code page. The page asks for a name only when this browser has none. */
function readFirstPassword(
  input: { name: unknown; password: unknown; confirm: unknown },
  signupName: string | undefined,
): { choice: FirstPassword; fieldErrors?: FinishSignupResult["fieldErrors"] } {
  const choice = { name: signupName ?? text(input?.name).trim(), password: text(input?.password) };
  const fieldErrors = {
    name: checkFullName(choice.name),
    password: checkNewPassword(choice.password),
    confirm: checkConfirmation(choice.password, text(input?.confirm)),
  };
  const wrong = fieldErrors.name || fieldErrors.password || fieldErrors.confirm;
  return wrong ? { choice, fieldErrors } : { choice };
}

/** Saves both in one step, so neither is ever saved without the other. */
async function saveFirstPassword(
  supabase: Awaited<ReturnType<typeof createClient>>,
  { name, password }: FirstPassword,
): Promise<FinishSignupResult | undefined> {
  const { error } = await supabase.auth.updateUser({ password, data: { full_name: name } });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: weakPasswordMessage(error) } };
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (needsNewerSignIn(error)) {
      return { error: "It has been too long since you confirmed your email. Log out, then use Forgot password to choose one." };
    }
    return { error: "Your email is confirmed, but we couldn’t save your password. Try again in a minute." };
  }
  await supabase.auth.signOut({ scope: "others" });
}

export async function resendCode(): Promise<FormResult & { expired?: boolean }> {
  const signup = readPendingSignup((await cookies()).get(SIGNUP)?.value);
  if (!signup) return { expired: true };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: signup.email });
  if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
  // Anything else looks like success, so the answer doesn't depend on the account.
  return {};
}

// ---------------------------------------------------------------------------
// Log in
// ---------------------------------------------------------------------------

export async function logIn(input: { email: unknown; password: unknown }): Promise<FormResult<"email" | "password">> {
  const email = text(input?.email).trim().toLowerCase();
  const password = text(input?.password);
  const fieldErrors = {
    email: checkEmail(email),
    password: password ? undefined : "Enter your password.",
  };
  if (fieldErrors.email || fieldErrors.password) return { fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  const cookieStore = await cookies();

  if (error) {
    // Supabase only says this after the password was right, so it tells the
    // person nothing they didn't know. That password still isn't trusted:
    // whoever owns the email types a fresh code and chooses a new one. Keep
    // the name only if it was typed for this email in this browser.
    if (error.code === "email_not_confirmed") {
      await supabase.auth.resend({ type: "signup", email });
      const signup = readPendingSignup(cookieStore.get(SIGNUP)?.value);
      const name = signup?.email === email ? signup.name : undefined;
      cookieStore.set(SIGNUP, writePendingSignup({ email, name }), cookieOptions(SIGNUP_MINUTES * 60));
      redirect("/verify-email");
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (error.code === "invalid_credentials" || error.status === 400) return { error: WRONG_LOGIN };
    return { error: SOMETHING_WENT_WRONG };
  }

  cookieStore.delete(SIGNUP);
  cookieStore.delete(RECOVERY);

  const { data: member } = await supabase
    .from("members")
    .select("workspace_id")
    .eq("user_id", data.user.id)
    .limit(1)
    .maybeSingle();
  redirect(member ? "/dashboard" : "/create-workspace");
}

// ---------------------------------------------------------------------------
// Forgot password and the reset link
// ---------------------------------------------------------------------------

export async function forgotPassword(input: { email: unknown }): Promise<FormResult<"email">> {
  const email = text(input?.email).trim().toLowerCase();
  const problem = checkEmail(email);
  if (problem) return { fieldErrors: { email: problem } };

  // Next.js has already checked that this action came from our own site.
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: origin ? `${origin}/reset-password` : undefined,
  });
  if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
  // Sent, not sent, or no account: the page says the same thing.
  return {};
}

export type ResetResult = FormResult<"password" | "confirm"> & { expired?: boolean; done?: boolean };

/**
 * Uses up the reset link only now, when the person saves, because some email
 * scanners open links to check them. Then signs out every other device.
 */
export async function resetPassword(input: {
  tokenHash: unknown;
  password: unknown;
  confirm: unknown;
}): Promise<ResetResult> {
  const tokenHash = text(input?.tokenHash);
  const password = text(input?.password);
  const confirm = text(input?.confirm);

  const fieldErrors = {
    password: checkNewPassword(password),
    confirm: checkConfirmation(password, confirm),
  };
  if (fieldErrors.password || fieldErrors.confirm) return { fieldErrors };

  const cookieStore = await cookies();
  const supabase = await createClient();

  // A link checked a moment ago, whose password was turned down, can be
  // tried again without a new email. Only for that same sign-in.
  let checked = false;
  const pendingSession = cookieStore.get(RECOVERY)?.value;
  if (pendingSession) {
    const { data } = await supabase.auth.getClaims();
    checked = Boolean(data?.claims && data.claims.session_id === pendingSession && recoveryIsRecent(data.claims.amr));
  }

  if (!checked) {
    if (!tokenHash) return { expired: true };
    const { data, error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (error) {
      if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
      return { expired: true };
    }
    const sessionId = data.session ? sessionIdOf(data.session.access_token) : null;
    if (sessionId) cookieStore.set(RECOVERY, sessionId, cookieOptions(RECOVERY_MINUTES * 60));
  }

  // No password yet means this link also confirmed the email. A name saved
  // before that could be a stranger's, so drop it: workspace setup asks.
  let firstPassword: boolean;
  try {
    firstPassword = !(await hasPassword(supabase));
  } catch {
    return { error: SOMETHING_WENT_WRONG };
  }
  const { error } = await supabase.auth.updateUser(
    firstPassword ? { password, data: { full_name: null } } : { password },
  );
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: weakPasswordMessage(error) } };
    if (error.code === "same_password") {
      return { fieldErrors: { password: "Choose a password you haven’t used here before." } };
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (error.status === 401 || error.status === 403) return { expired: true };
    return { error: SOMETHING_WENT_WRONG };
  }

  await supabase.auth.signOut({ scope: "others" });
  cookieStore.delete(RECOVERY);
  cookieStore.delete(SIGNUP);
  return { done: true };
}

/** The sign-in came from a reset link in the last few minutes. */
function recoveryIsRecent(amr: unknown) {
  if (!Array.isArray(amr)) return false;
  const since = Date.now() / 1000 - RECOVERY_MINUTES * 60;
  return amr.some(
    (entry) =>
      typeof entry === "object" &&
      entry !== null &&
      ["otp", "recovery"].includes((entry as { method?: string }).method ?? "") &&
      ((entry as { timestamp?: number }).timestamp ?? 0) >= since,
  );
}

/** Reads the sign-in's id from a pass Supabase has just given us. */
function sessionIdOf(accessToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.session_id === "string" ? payload.session_id : null;
  } catch {
    return null;
  }
}
