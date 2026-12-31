"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/auth";
import { RECOVERY_COOKIE, SIGNUP_COOKIE } from "@/lib/auth-cookies";
import { INVENTED_DATA_COOKIE, inventedDataAllowed } from "@/lib/invented-data";
import { createClient } from "@/lib/supabase/server";

/** Logs out on this device only. Other devices stay logged in. */
export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const cookieStore = await cookies();
  cookieStore.delete(RECOVERY_COOKIE);
  cookieStore.delete(SIGNUP_COOKIE);
  // Forget the pages this browser kept, so Back can't show them again.
  revalidatePath("/", "layout");
  redirect("/login");
}

/**
 * Development and demo only: fills the screens with invented jobs and
 * candidates, so the screens not yet connected to the database can still be
 * viewed. Does nothing in the live app.
 */
export async function setInventedData(on: boolean) {
  if (!inventedDataAllowed) return;
  await requireWorkspace();
  const cookieStore = await cookies();
  if (on === true) {
    cookieStore.set(INVENTED_DATA_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  } else {
    cookieStore.delete(INVENTED_DATA_COOKIE);
  }
  refresh();
}
