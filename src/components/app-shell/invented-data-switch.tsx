"use client";

import { useTransition } from "react";
import { setInventedData } from "@/app/(app)/actions";
import { Switch } from "@/components/ui/fields";
import { inventedDataAllowed } from "@/lib/invented-data";

/**
 * Development only: fills the screens not yet connected to the database with
 * invented jobs and candidates. Never shows in the live app.
 */
export function InventedDataSwitch({ on }: { on: boolean }) {
  const [pending, startTransition] = useTransition();
  if (!inventedDataAllowed) return null;
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-sm">
      <Switch
        label="Invented data"
        description="Development only. Fills the screens that aren’t connected yet."
        checked={on}
        disabled={pending}
        onChange={(next) => startTransition(() => setInventedData(next))}
      />
    </div>
  );
}
