import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreeningView } from "./screening-view";

export const metadata: Metadata = { title: "AI screening" };

export default function ScreeningPage() {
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
      <ScreeningView />
    </Suspense>
  );
}
