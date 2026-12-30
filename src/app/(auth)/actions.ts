"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  isTooManyTries,
  isWaitForNextEmail,
  SOMETHING_WENT_WRONG,
  TOO_MANY_TRIES,
  weakPasswordMessage,
  WRONG_CODE,
  WRONG_LOGIN,
} from "@/lib/auth-messages";
import { PENDING_EMAIL_COOKIE as PENDING_EMAIL, RECOVERY_COOKIE as RECOVERY } from "@/lib/auth-cookies";
import { createClient } from "@/lib/supabase/server";
import { checkEmail, passwordIsStrong } from "@/lib/validation";

// Sign up, the 6-digit code, log in and passwords. These run on the server.
// Whatever the email, the answer reads the same, so nobody can use these
// pages to find out who has an account.

export type FormResult<Field extends string = string> = {
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
};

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

function checkNewPassword(password: string): string | undefined {
  if (!passwordIsStrong(password)) return "Choose a password that meets both rules below.";
  if (password.length > 72) return "Use 72 characters or fewer.";
}

// ---------------------------------------------------------------------------
// Sign up and the 6-digit code
// ---------------------------------------------------------------------------

export async function signUp(input: {
  name: unknown;
  email: unknown;
  password: unknown;
}): Promise<FormResult<"name" | "email" | "password">> {
  const name = text(input?.name).trim();
  const email = text(input?.email).trim().toLowerCase();
  const password = text(input?.password);

  const fieldErrors = {
    name: !name ? "Enter your full name." : name.length > 100 ? "Use 100 characters or fewer." : undefined,
    email: checkEmail(email),
    password: checkNewPassword(password),
  };
  if (fieldErrors.name || fieldErrors.email || fieldErrors.password) return { fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name } },
  });

  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: weakPasswordMessage(error) } };
    if (error.code === "email_address_invalid" || error.code === "validation_failed") {
      return { fieldErrors: { email: "Enter an email address like name@company.com." } };
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    // An address that already has an account carries on like a new one.
    if (!isWaitForNextEmail(error) && error.code !== "user_already_exists" && error.code !== "email_exists") {
      return { error: SOMETHING_WENT_WRONG };
    }
  }

  (await cookies()).set(PENDING_EMAIL, email, cookieOptions(60 * 60));
  redirect("/verify-email");
}

export async function verifyCode(input: { code: unknown }): Promise<FormResult & { expired?: boolean }> {
  const code = text(input?.code);
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6 digits from the email." };

  const cookieStore = await cookies();
  const email = cookieStore.get(PENDING_EMAIL)?.value;
  if (!email) return { expired: true };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (error.code === "otp_expired" || error.code === "validation_failed" || error.status === 403) {
      return { error: WRONG_CODE };
    }
    return { error: SOMETHING_WENT_WRONG };
  }

  cookieStore.delete(PENDING_EMAIL);
  redirect("/create-workspace");
}

export async function resendCode(): Promise<FormResult & { expired?: boolean }> {
  const email = (await cookies()).get(PENDING_EMAIL)?.value;
  if (!email) return { expired: true };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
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
    // person nothing they didn't know. Send a fresh code and ask for it.
    if (error.code === "email_not_confirmed") {
      await supabase.auth.resend({ type: "signup", email });
      cookieStore.set(PENDING_EMAIL, email, cookieOptions(60 * 60));
      redirect("/verify-email");
    }
    if (isTooManyTries(error)) return { error: TOO_MANY_TRIES };
    if (error.code === "invalid_credentials" || error.status === 400) return { error: WRONG_LOGIN };
    return { error: SOMETHING_WENT_WRONG };
  }

  cookieStore.delete(PENDING_EMAIL);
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
    confirm: !confirm
      ? "Type your new password again."
      : confirm !== password
        ? "The passwords don't match. Type the same password in both boxes."
        : undefined,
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

  const { error } = await supabase.auth.updateUser({ password });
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
