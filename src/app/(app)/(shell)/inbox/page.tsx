import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth";
import { InboxRoute, InboxView } from "./inbox-view";

export const metadata: Metadata = { title: "Inbox" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function InboxPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return (
    // Links from the dashboard carry the job and date in the page address,
    // which is only known in the browser.
    <Suspense fallback={<InboxView />}>
      <InboxRoute />
    </Suspense>
  );
}
