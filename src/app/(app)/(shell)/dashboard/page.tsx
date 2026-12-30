import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function DashboardPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return <DashboardView />;
}
