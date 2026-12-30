import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/brand";
import { pageWidth } from "@/lib/page-width";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className={`${pageWidth} flex min-h-dvh flex-col justify-center py-10`}>
      <div className="flex w-full max-w-xl flex-col items-start gap-6 md:mx-auto">
        <Logo />
        <div>
          <h1 className="text-[30px] font-bold leading-tight">We can’t find that page</h1>
          <p className="mt-2 text-muted">Check the address, or go back to the dashboard.</p>
        </div>
        <ButtonLink href="/dashboard" size="lg">
          Go to dashboard
        </ButtonLink>
      </div>
    </main>
  );
}
