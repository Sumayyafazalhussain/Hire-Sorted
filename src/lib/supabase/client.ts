import { createBrowserClient } from "@supabase/ssr";

// Supabase for code that runs in the browser ("use client" components).
// It uses the publishable key, which is safe to show to the browser: the
// database rules (row level security) decide what each person can see.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
