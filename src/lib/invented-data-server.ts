import "server-only";

import { cookies } from "next/headers";
import { INVENTED_DATA_COOKIE, inventedDataAllowed } from "@/lib/invented-data";

/** Whether this browser has "Invented data" switched on. Always no in the live app, unless it's a demo. */
export async function inventedDataOn(): Promise<boolean> {
  return inventedDataAllowed && (await cookies()).get(INVENTED_DATA_COOKIE)?.value === "1";
}
