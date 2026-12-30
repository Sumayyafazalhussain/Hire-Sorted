import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailsRoute, EmailsView } from "./emails-view";

export const metadata: Metadata = { title: "Emails" };

export default function EmailsPage() {
  return (
    // A link, such as "Email these candidates", can open Write email with the
    // candidates chosen. The page address is only known in the browser.
    <Suspense fallback={<EmailsView />}>
      <EmailsRoute />
    </Suspense>
  );
}
