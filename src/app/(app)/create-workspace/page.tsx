import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogOutIcon } from "@/components/icons";
import { Logo } from "@/components/ui/brand";
import { getMembership, hasPassword, requireUser } from "@/lib/auth";
import { pageWidth } from "@/lib/page-width";
import { createClient } from "@/lib/supabase/server";
import { logOut } from "../actions";
import { WorkspaceSetup } from "./workspace-setup";

export const metadata: Metadata = { title: "Set up your workspace" };

// After signing up and before the dashboard: company details, then the
// inbox. The rest of the app stays locked until this is done.
// Testing the inbox connection can take a while with a slow mail server.
export const maxDuration = 60;

export default function CreateWorkspacePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-desk">
      <header className={`${pageWidth} flex items-center justify-between gap-4 py-5`}>
        <Link href="/" className="inline-flex rounded-md" aria-label="HireSorted home">
          <Logo />
        </Link>
        <form action={logOut}>
          <button
            type="submit"
            className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-[15px] text-ink-soft transition-colors hover:bg-paper hover:text-ink"
          >
            <LogOutIcon width={18} height={18} className="shrink-0" />
            Log out
          </button>
        </form>
      </header>
      <main className={`${pageWidth} flex flex-1 items-start justify-center pb-10 sm:pt-4`}>
        {/* Who is signed in is checked on the server for each request. */}
        <Suspense
          fallback={
            <div
              aria-busy="true"
              className="h-[34rem] w-full max-w-[600px] animate-pulse rounded-2xl border border-line bg-paper"
            />
          }
        >
          <Setup />
        </Suspense>
      </main>
    </div>
  );
}

async function Setup() {
  const user = await requireUser();
  // One workspace per person: anyone who has one goes to it.
  if (await getMembership()) redirect("/dashboard");
  // The code was accepted but no password is saved yet: finish that first.
  if (!(await hasPassword(await createClient()))) redirect("/verify-email");
  const firstName = user.signupName.split(/\s+/)[0] ?? "";
  return <WorkspaceSetup firstName={firstName} askName={!user.signupName} />;
}
