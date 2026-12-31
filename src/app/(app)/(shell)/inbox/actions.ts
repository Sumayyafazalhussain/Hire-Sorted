"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { inventedDataOn } from "@/lib/invented-data-server";
import { createClient } from "@/lib/supabase/server";

// Changes that only touch our own database, with the person's own pass. The
// mailbox itself is never changed. Reading it happens in /api/inbox.

export type InboxChangeResult = { done?: boolean; error?: string };

const INVENTED_ON = "Nothing was changed, because invented data is switched on. Switch it off first.";
const NOT_CHANGED = "That didn’t work, so nothing changed. Try again in a minute.";

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/**
 * Removes emails from HireSorted, or puts them back. A removed email keeps
 * its place in the database, so the next check doesn't add it again.
 */
async function setRemoved(ids: unknown, removedAt: string | null): Promise<InboxChangeResult> {
  const { workspace } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 || !ids.every(isId)) return { error: NOT_CHANGED };

  const supabase = await createClient();
  // The ids travel in the address of the request, so not too many at once.
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase
      .from("inbox_messages")
      .update({ removed_at: removedAt })
      .eq("workspace_id", workspace.id)
      .in("id", ids.slice(i, i + 100));
    if (error) {
      revalidatePath("/", "layout");
      return { error: i === 0 ? NOT_CHANGED : "Only some of the emails were changed. Try again in a minute." };
    }
  }
  revalidatePath("/", "layout");
  return { done: true };
}

export async function removeEmails(ids: unknown): Promise<InboxChangeResult> {
  return await setRemoved(ids, new Date().toISOString());
}

export async function restoreEmails(ids: unknown): Promise<InboxChangeResult> {
  return await setRemoved(ids, null);
}

/** Deletes the connection. The database deletes the password and the loaded emails with it. */
export async function disconnectInbox(): Promise<InboxChangeResult> {
  const { workspace, role } = await requireWorkspace();
  if (await inventedDataOn()) return { error: INVENTED_ON };
  if (role !== "admin") return { error: "Only an admin of this workspace can disconnect the inbox." };
  const supabase = await createClient();
  const { error } = await supabase.from("email_connections").delete().eq("workspace_id", workspace.id);
  if (error) return { error: NOT_CHANGED };
  revalidatePath("/", "layout");
  return { done: true };
}
