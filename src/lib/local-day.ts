"use client";

import { useSyncExternalStore } from "react";

// Dates such as "Today" depend on the clock of the person looking. The server
// doesn't know it, so the page starts with the server's date and corrects
// itself as soon as it's ready in the browser.

const DAY_MS = 86_400_000;

/** Looks at the clock again when someone comes back to the tab, in case it's tomorrow. */
function onReturn(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}

const localDayNumber = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
const pad = (n: number) => String(n).padStart(2, "0");

export type Clock = {
  /** The current day, for formatDaysAgo(). */
  today: Date;
  daysAgo: (iso: string) => number;
  time: (iso: string) => string;
};

/** The person's own clock. `loadedAt` is when the server made the page. */
export function useClock(loadedAt: string): Clock {
  const day = useSyncExternalStore(onReturn, () => localDayNumber(new Date()), () => null);
  if (day === null) {
    const now = Math.floor(new Date(loadedAt).getTime() / DAY_MS);
    return {
      today: new Date(now * DAY_MS),
      daysAgo: (iso) => Math.max(0, now - Math.floor(new Date(iso).getTime() / DAY_MS)),
      time: (iso) => iso.slice(11, 16),
    };
  }
  return {
    today: new Date(day * DAY_MS),
    daysAgo: (iso) => Math.max(0, day - localDayNumber(new Date(iso))),
    time: (iso) => {
      const date = new Date(iso);
      return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    },
  };
}
