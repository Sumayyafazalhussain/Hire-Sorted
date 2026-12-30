import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

// A quick check that the app can reach Supabase. Open /api/supabase-check
// while running `npm run dev`. It's turned off in the live app.
export async function GET() {
  await connection();
  if (process.env.NODE_ENV !== "development") {
    return new Response("Not found", { status: 404 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return Response.json(
      {
        connected: false,
        message:
          "Supabase isn't set up. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart npm run dev.",
      },
      { status: 500 },
    );
  }

  // Ask for one workspace as a signed-out visitor. Any answer from the
  // database, even "no", proves the app reached it.
  const supabase = await createClient();
  const { error, status } = await supabase.from("workspaces").select("id").limit(1);

  if (!error) {
    return Response.json({
      connected: true,
      message: "Connected to Supabase. Signed-out visitors can read the workspaces table, which they shouldn't. Check its rules.",
    });
  }
  if (error.code === "PGRST205") {
    return Response.json({
      connected: true,
      message: "Connected to Supabase. The tables aren't created yet.",
    });
  }
  if (error.code === "42501") {
    return Response.json({
      connected: true,
      message: "Connected to Supabase. Signed-out visitors can't read workspaces, as planned.",
    });
  }
  if (status === 401) {
    return Response.json(
      {
        connected: false,
        message: "Supabase turned down the key. Check NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      },
      { status: 503 },
    );
  }
  return Response.json(
    { connected: false, message: `Couldn't reach Supabase: ${error.message || "no answer"}` },
    { status: 503 },
  );
}
