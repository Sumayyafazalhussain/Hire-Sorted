import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyForm, VerifyFormWithEmail } from "./verify-form";

export const metadata: Metadata = { title: "Check your email" };

export default function VerifyEmailPage() {
  return (
    <>
      <h1 className="text-[30px] font-bold leading-tight">Check your email</h1>
      {/* The email address comes from the page address, which is only known
          in the browser. Until then, show the form without it. */}
      <Suspense fallback={<VerifyForm email={null} />}>
        <VerifyFormWithEmail />
      </Suspense>
    </>
  );
}
