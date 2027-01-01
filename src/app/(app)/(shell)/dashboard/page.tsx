import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { getApplications } from "@/lib/cvs";
import { inventedDataOn } from "@/lib/invented-data-server";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function DashboardPage() {
  // Checked on the server for every page, not only in the layout.
  const { workspace } = await requireWorkspace();
  return <DashboardView start={(await inventedDataOn()) ? null : await getApplications(workspace.id, false)} />;
}
