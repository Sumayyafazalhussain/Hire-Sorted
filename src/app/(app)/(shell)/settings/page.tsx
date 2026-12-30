import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth";
import { SettingsRoute, SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function SettingsPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return (
    // Which section is open comes from the page address, which is only known
    // in the browser.
    <Suspense fallback={<SettingsView />}>
      <SettingsRoute />
    </Suspense>
  );
}
