import { PhoneHeader, PhoneTabs } from "@/components/app-shell/phone-nav";
import { Sidebar } from "@/components/app-shell/sidebar";
import { pageWidth } from "@/lib/page-width";

// Every screen after login: a menu on the left on a laptop or tablet,
// and a top bar with tabs along the bottom on a phone.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-desk md:flex">
      <a
        href="#content"
        className="sr-only z-50 rounded-lg bg-paper px-4 py-3 font-bold text-pen focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <PhoneHeader />
        <main
          id="content"
          className={`${pageWidth} flex-1 pb-28 pt-6 md:pb-12 md:pt-8`}
        >
          {children}
        </main>
      </div>
      <PhoneTabs />
    </div>
  );
}
