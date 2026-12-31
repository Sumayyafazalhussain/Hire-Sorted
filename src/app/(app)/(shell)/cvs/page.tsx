import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth";
import { getPeople } from "@/lib/cvs";
import { inventedDataOn } from "@/lib/invented-data-server";
import { CvsRoute, CvsView } from "./cvs-view";

export const metadata: Metadata = { title: "All CVs" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function CvsPage() {
  // Checked on the server for every page, not only in the layout.
  const { workspace } = await requireWorkspace();
  const start = (await inventedDataOn()) ? null : await getPeople(workspace.id);
  return (
    // A link can ask for the upload window, one job or one person, through the
    // page address, which is only known in the browser.
    <Suspense fallback={<CvsView start={start} />}>
      <CvsRoute start={start} />
    </Suspense>
  );
}
