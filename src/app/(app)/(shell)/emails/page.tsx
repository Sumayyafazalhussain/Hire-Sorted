import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth";
import { EmailsRoute, EmailsView } from "./emails-view";

export const metadata: Metadata = { title: "Emails" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function EmailsPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return (
    // A link, such as "Email these candidates", can open Write email with the
    // candidates chosen. The page address is only known in the browser.
    <Suspense fallback={<EmailsView />}>
      <EmailsRoute />
    </Suspense>
  );
}
