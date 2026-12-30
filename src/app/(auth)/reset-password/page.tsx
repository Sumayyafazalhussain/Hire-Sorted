import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm, ResetPasswordFromLink } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password",
  // The page address carries the reset link's code. Never pass it to other sites.
  referrer: "no-referrer",
};

// Opened from the reset email. Opening it uses nothing up: the link is
// checked only when the person saves a new password.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordForm tokenHash={null} loading />}>
      <ResetPasswordFromLink />
    </Suspense>
  );
}
