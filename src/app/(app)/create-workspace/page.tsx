import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui/brand";
import { pageWidth } from "@/lib/page-width";
import { WorkspaceSetup } from "./workspace-setup";

export const metadata: Metadata = { title: "Set up your workspace" };

// After signing up and before the dashboard: company details, then the
// inbox. The rest of the app stays locked until this is done.
export default function CreateWorkspacePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-desk">
      <header className={`${pageWidth} py-5`}>
        <Link href="/" className="inline-flex rounded-md" aria-label="HireSorted home">
          <Logo />
        </Link>
      </header>
      <main className={`${pageWidth} flex flex-1 items-start justify-center pb-10 sm:pt-4`}>
        <WorkspaceSetup />
      </main>
    </div>
  );
}
