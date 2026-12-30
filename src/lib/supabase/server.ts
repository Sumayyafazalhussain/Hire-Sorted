import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Supabase for code that runs on the server: Server Components, Server
// Functions and Route Handlers. Make a new one for every request, never share
// one between requests. It reads the signed-in person from their cookies, so
// the database rules apply to them, not to an admin.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Components can't set cookies. This is safe to ignore once
            // the proxy refreshes sign-ins, which comes with login in step 3.
          }
        },
      },
    },
  );
}
