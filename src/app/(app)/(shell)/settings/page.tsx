import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsRoute, SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    // Which section is open comes from the page address, which is only known
    // in the browser.
    <Suspense fallback={<SettingsView />}>
      <SettingsRoute />
    </Suspense>
  );
}
