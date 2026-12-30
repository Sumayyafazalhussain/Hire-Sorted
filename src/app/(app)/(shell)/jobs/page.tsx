import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { JobsView } from "./jobs-view";

export const metadata: Metadata = { title: "Jobs" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function JobsPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return <JobsView />;
}
