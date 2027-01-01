import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth";
import { getApplications } from "@/lib/cvs";
import { inventedDataOn } from "@/lib/invented-data-server";
import { ScreeningView } from "./screening-view";

export const metadata: Metadata = { title: "AI screening" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function ScreeningPage() {
  // Checked on the server for every page, not only in the layout.
  const { workspace } = await requireWorkspace();
  const start = (await inventedDataOn()) ? null : await getApplications(workspace.id, true);
  return (
    // The chosen job and candidate are in the page address, which is only
    // known in the browser. Show a quiet placeholder until then.
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true">
          <h1 className="text-[30px] font-bold leading-tight">AI screening</h1>
          <div className="h-11 w-72 animate-pulse rounded-[10px] bg-line-soft" />
          <div className="h-96 animate-pulse rounded-2xl bg-line-soft" />
        </div>
      }
    >
      <ScreeningView start={start} />
    </Suspense>
  );
}
