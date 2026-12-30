import type { Metadata } from "next";
import { Suspense } from "react";
import { CvsRoute, CvsView } from "./cvs-view";

export const metadata: Metadata = { title: "All CVs" };

export default function CvsPage() {
  return (
    // A link can ask for the upload window to open, through the page address,
    // which is only known in the browser.
    <Suspense fallback={<CvsView />}>
      <CvsRoute />
    </Suspense>
  );
}
