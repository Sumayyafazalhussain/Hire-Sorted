import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxRoute, InboxView } from "./inbox-view";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    // Links from the dashboard carry the job and date in the page address,
    // which is only known in the browser.
    <Suspense fallback={<InboxView />}>
      <InboxRoute />
    </Suspense>
  );
}
