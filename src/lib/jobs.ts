import "server-only";

import { io } from "next/cache";
import { cache } from "react";
import type { Job, JobStatus, RequirementKind } from "@/lib/fake-data";
import { createClient } from "@/lib/supabase/server";

type JobRow = {
  id: string;
  code: string;
  title: string;
  city: string;
  description: string;
  min_years: number;
  max_years: number;
  status: JobStatus;
  created_at: string;
  requirements: { id: string; label: string; kind: RequirementKind; position: number }[];
};

type CountRow = { job_id: string; total: number; not_reviewed: number; shortlisted: number };

/**
 * The workspace's jobs, newest first, with their requirements and how many
 * candidates each one has. Read with the signed-in person's own pass, so the
 * database rules decide what comes back. Call requireWorkspace() first.
 */
export const getJobs = cache(async (workspaceId: string): Promise<Job[]> => {
  await io();
  const supabase = await createClient();
  const [jobs, counts] = await Promise.all([
    supabase
      .from("jobs")
      .select(
        "id, code, title, city, description, min_years, max_years, status, created_at, requirements:job_requirements (id, label, kind, position)",
      )
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .order("id"),
    supabase.rpc("job_counts"),
  ]);
  if (jobs.error || counts.error) throw new Error("Couldn't load your jobs. Refresh the page to try again.");

  const countsByJob = new Map((counts.data as CountRow[]).map((row) => [row.job_id, row]));
  return (jobs.data as JobRow[]).map((row) => {
    const count = countsByJob.get(row.id);
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      city: row.city,
      status: row.status,
      createdAt: row.created_at,
      experience: { min: row.min_years, max: row.max_years },
      description: row.description,
      requirements: [...row.requirements]
        .sort((a, b) => a.position - b.position)
        // The lines that prove each one belong to a person, so AI screening asks for them.
        .map(({ id, label, kind }) => ({ id, label, kind, met: [], partly: [] })),
      counts: {
        total: count?.total ?? 0,
        notReviewed: count?.not_reviewed ?? 0,
        shortlisted: count?.shortlisted ?? 0,
      },
    };
  });
});
