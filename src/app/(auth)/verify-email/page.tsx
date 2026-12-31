import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser, hasPassword } from "@/lib/auth";
import { readPendingSignup, SIGNUP_COOKIE } from "@/lib/auth-cookies";
import { createClient } from "@/lib/supabase/server";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Check your email" };

// Finishes signing up: the 6-digit code and the password, on one page. Only
// someone who can read the email gets to choose the password.
export default function VerifyEmailPage() {
  return (
    // The email address is kept in a cookie only the server can read, not in
    // the page address. Until it's read, show the form without it.
    <Suspense fallback={<VerifyForm email={null} askName={false} loading />}>
      <FinishSignup />
    </Suspense>
  );
}

async function FinishSignup() {
  const signup = readPendingSignup((await cookies()).get(SIGNUP_COOKIE)?.value);

  // Signed in here means the code was accepted. Without a password yet, the
  // person chooses one now, with no new code.
  const user = await getUser();
  if (user) {
    if (await hasPassword(await createClient())) redirect("/dashboard");
    const knowsName = signup?.email === user.email && Boolean(signup.name);
    return <VerifyForm email={user.email} askName={!knowsName} confirmed />;
  }

  return <VerifyForm email={signup?.email ?? null} askName={Boolean(signup) && !signup?.name} />;
}
