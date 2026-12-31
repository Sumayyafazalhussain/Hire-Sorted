import type { InboxFormErrors } from "./inbox-rules";

// Calls our own /api/inbox routes from the browser. They're separate from the
// page's own actions, so a slow mail server never holds up anything else.

export type Failed = { error?: string; errors?: InboxFormErrors; field?: "password" | "host" | null };

const NO_REPLY = "We couldn’t reach HireSorted. Check your internet connection and try again.";

export async function askInbox<T extends object>(
  path: "check" | "skipped" | "add" | "connect" | "password" | "test",
  body: object = {},
): Promise<Partial<T> & Failed> {
  try {
    const response = await fetch(`/api/inbox/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data: unknown = await response.json();
    if (data && typeof data === "object") return data as Partial<T> & Failed;
  } catch {
    // Offline, or the answer wasn't ours.
  }
  return { error: NO_REPLY } as Partial<T> & Failed;
}
