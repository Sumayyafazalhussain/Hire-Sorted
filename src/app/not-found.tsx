import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/brand";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-6 px-5 py-10 sm:px-10 md:mx-auto md:max-w-xl">
      <Logo />
      <div>
        <h1 className="text-[30px] font-bold leading-tight">We can’t find that page</h1>
        <p className="mt-2 text-muted">Check the address, or go back to the dashboard.</p>
      </div>
      <ButtonLink href="/dashboard" size="lg">
        Go to dashboard
      </ButtonLink>
    </main>
  );
}
