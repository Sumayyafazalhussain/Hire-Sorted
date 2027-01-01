import { Suspense } from "react";
import { PhoneHeader, PhoneTabs } from "@/components/app-shell/phone-nav";
import { Sidebar } from "@/components/app-shell/sidebar";
import { ImportsProvider } from "@/components/imports";
import { ReadingProvider } from "@/components/reading";
import { getAiKey } from "@/lib/ai-key";
import { requireWorkspace } from "@/lib/auth";
import { canImport } from "@/lib/cv/scan";
import { getInbox } from "@/lib/inbox";
import { inventedDataOn } from "@/lib/invented-data-server";
import { getJobs } from "@/lib/jobs";
import { pageWidth } from "@/lib/page-width";
import { StoreProvider } from "@/lib/store";

// Every screen after login: a menu on the left on a laptop or tablet,
// and a top bar with tabs along the bottom on a phone.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // Nothing of the app shows until the server has checked who is signed in.
    <Suspense fallback={<Checking />}>
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}

async function SignedInShell({ children }: { children: React.ReactNode }) {
  // Signed-out people go to log in, and people without a workspace to setup.
  const { user, fullName, workspace, role } = await requireWorkspace();
  const invented = await inventedDataOn();
  // With invented data on, only the invented jobs and emails show.
  const [jobs, inbox, ai] = invented
    ? [[], null, null]
    : await Promise.all([getJobs(workspace.id), getInbox(workspace.id), getAiKey(workspace.id)]);

  return (
    // A different person, workspace or data setting starts a fresh store.
    <StoreProvider
      key={`${user.id}:${workspace.id}:${invented}`}
      start={{
        user: { name: fullName, email: user.email },
        workspace: {
          name: workspace.name,
          industry: workspace.industry,
          size: workspace.size,
          country: workspace.country,
        },
        retentionMonths: workspace.retentionMonths,
        jobs,
        inbox,
        ai,
        isAdmin: role === "admin",
        invented,
      }}
    >
      <ImportsProvider canImport={canImport()}>
        <ReadingProvider>
          <div className="min-h-dvh bg-desk md:flex">
            <a
              href="#content"
              className="sr-only z-50 rounded-lg bg-paper px-4 py-3 font-bold text-pen focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
            >
              Skip to content
            </a>
            <Sidebar invented={invented} />
            <div className="flex min-w-0 flex-1 flex-col">
              <PhoneHeader invented={invented} />
              <main id="content" className={`${pageWidth} flex-1 pb-28 pt-6 md:pb-12 md:pt-8`}>
                {children}
              </main>
            </div>
            <PhoneTabs />
          </div>
        </ReadingProvider>
      </ImportsProvider>
    </StoreProvider>
  );
}

/** Shown for a moment while the sign-in is checked. */
function Checking() {
  return (
    <div className="min-h-dvh bg-desk md:flex" aria-busy="true">
      <div className="hidden h-dvh w-60 shrink-0 border-r border-line bg-paper md:block lg:w-64" />
      <p className="sr-only" role="status">
        Loading…
      </p>
    </div>
  );
}
