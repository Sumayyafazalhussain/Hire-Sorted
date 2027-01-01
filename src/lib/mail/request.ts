import "server-only";

import { inventedDataOn } from "@/lib/invented-data-server";

// What every /api/inbox, /api/cv and /api/ai route does first. Then each one checks
// who is asking.

export function answer(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export const LOGGED_OUT = "You’ve been logged out. Log in again, then try once more.";
export const NOT_ADMIN = "Only an admin of this workspace can do this.";
export const NOT_CONNECTED = "No inbox is connected.";

/** True when the request comes from our own pages, not from another website. */
function fromOurPages(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(origin && host) && new URL(origin!).host === host;
  } catch {
    return false;
  }
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
/** The list of ids, or null when it isn't one. */
export const asIds = (value: unknown, most: number): string[] | null =>
  Array.isArray(value) && value.length <= most && value.every(isId) ? [...new Set(value as string[])] : null;

/** The JSON that was sent, or the answer to give instead. A long list of ids needs a higher `most`. */
export async function readRequest(request: Request, most = 10_000): Promise<Record<string, unknown> | Response> {
  if (!fromOurPages(request) || !request.headers.get("content-type")?.startsWith("application/json")) {
    return answer({ error: "This request isn’t allowed." }, 403);
  }
  // The switch only changes what's shown. The real inbox stays as it is.
  if (await inventedDataOn()) {
    return answer({ error: "Invented data is switched on, so your real inbox, CVs and AI key aren’t used. Switch it off first." }, 409);
  }
  try {
    const text = await request.text();
    const body: unknown = text.length <= most ? JSON.parse(text) : null;
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Not JSON.
  }
  return answer({ error: "This request isn’t complete." }, 400);
}
