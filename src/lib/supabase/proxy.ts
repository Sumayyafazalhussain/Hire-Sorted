import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages that need someone signed in. The pages check again on the server, so
// this list only saves signed-out visitors a trip: it isn't the lock.
const appPaths = [
  "/dashboard",
  "/jobs",
  "/inbox",
  "/cvs",
  "/screening",
  "/candidates",
  "/emails",
  "/settings",
  "/create-workspace",
];

// Pages for people who aren't signed in. Signed-in people go to the dashboard.
// /reset-password isn't here: a link from a reset email must always open.
// Nor is /verify-email: after the code is accepted, the person is signed in
// but may still have to choose a password there. The page checks for itself.
const signedOutPaths = ["/login", "/signup", "/forgot-password"];

const startsWithAny = (path: string, list: string[]) =>
  list.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Runs before every page. It keeps the sign-in fresh: Supabase's access pass
 * lasts an hour, and this swaps it for a new one in the cookies when needed.
 * Follows Supabase's guide for Next.js server-side login.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          // Stops shared caches from keeping a page that carries a new sign-in.
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Supabase's guide: run nothing between creating the client and this call,
  // or people can be signed out at random.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  // A button or form on a page that's already open. Each server action checks
  // who is asking and sends signed-out people to log in itself. Redirecting it
  // here would give the page an answer it can't read.
  if (request.headers.has("next-action")) return response;

  if (!signedIn && startsWithAny(path, appPaths)) {
    return redirectKeepingCookies(request, response, "/login");
  }

  if (signedIn && startsWithAny(path, signedOutPaths)) {
    // getClaims only checks the pass itself. Ask Supabase whether this sign-in
    // still exists, so someone signed out on another device can log in again.
    // If it doesn't, the client removes the old cookies.
    const { data: live } = await supabase.auth.getUser();
    if (live.user) return redirectKeepingCookies(request, response, "/dashboard");
  }

  return response;
}

/** A redirect that still carries any refreshed sign-in cookies. */
function redirectKeepingCookies(request: NextRequest, from: NextResponse, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === "cache-control" || key.toLowerCase() === "expires" || key.toLowerCase() === "pragma") {
      redirect.headers.set(key, value);
    }
  });
  return redirect;
}
