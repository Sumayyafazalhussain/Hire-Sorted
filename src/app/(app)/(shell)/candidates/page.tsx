import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/auth";
import { CandidatesView } from "./candidates-view";

export const metadata: Metadata = { title: "Candidates" };

// Each visit waits for the server to check who is signed in.
export const instant = false;

export default async function CandidatesPage() {
  // Checked on the server for every page, not only in the layout.
  await requireWorkspace();
  return <CandidatesView />;
}
