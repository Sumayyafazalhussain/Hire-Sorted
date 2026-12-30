import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { PENDING_EMAIL_COOKIE } from "@/lib/auth-cookies";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Check your email" };

export default function VerifyEmailPage() {
  return (
    <>
      <h1 className="text-[30px] font-bold leading-tight">Check your email</h1>
      {/* The email address is kept in a cookie only the server can read, not
          in the page address. Until it's read, show the form without it. */}
      <Suspense fallback={<VerifyForm email={null} loading />}>
        <PendingEmail />
      </Suspense>
    </>
  );
}

async function PendingEmail() {
  const email = (await cookies()).get(PENDING_EMAIL_COOKIE)?.value ?? null;
  return <VerifyForm email={email} />;
}
