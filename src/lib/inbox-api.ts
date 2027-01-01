import type { InboxFormErrors } from "./inbox-rules";

// Calls our own /api/inbox, /api/cv and /api/ai routes from the browser. They're
// separate from the page's own actions, so a slow mail server or AI company
// never holds up anything else.

export type Failed = { error?: string; errors?: InboxFormErrors; field?: "password" | "host" | null };

const NO_REPLY = "We couldn’t reach HireSorted. Check your internet connection and try again.";

/** Sends one question to our own server. `status` is 0 when it couldn't be reached. */
async function post(url: string, body: object): Promise<{ data: object; status: number }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data: unknown = await response.json();
    if (data && typeof data === "object") return { data, status: response.status };
  } catch {
    // Offline, or the answer wasn't ours.
  }
  return { data: { error: NO_REPLY }, status: 0 };
}

export async function askInbox<T extends object>(
  path: "check" | "skipped" | "add" | "connect" | "password" | "test",
  body: object = {},
): Promise<Partial<T> & Failed> {
  return (await post(`/api/inbox/${path}`, body)).data as Partial<T> & Failed;
}

/** The same for /api/cv: importing, uploading and deleting CVs. */
export async function askCvs<T extends object>(
  path: "import" | "upload" | "next" | "cancel" | "delete",
  body: object = {},
): Promise<Partial<T> & { error?: string; status: number }> {
  const { data, status } = await post(`/api/cv/${path}`, body);
  return { ...(data as Partial<T> & { error?: string }), status };
}

/** The same for /api/ai: the AI key, and what's done with it. */
export async function askAi<T extends object>(
  path: "key" | "test" | "remove" | "next" | "retry" | "score" | "proof" | "draft",
  body: object = {},
): Promise<Partial<T> & { error?: string; status: number }> {
  const { data, status } = await post(`/api/ai/${path}`, body);
  return { ...(data as Partial<T> & { error?: string }), status };
}
