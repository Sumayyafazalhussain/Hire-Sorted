import { getUser } from "@/lib/auth";
import type { Job } from "@/lib/cv/experience";
import { answer, isId, LOGGED_OUT, readRequest } from "@/lib/mail/request";
import { createClient } from "@/lib/supabase/server";

// The lines from one person's CV that prove the requirements of one job, and
// which of their jobs are relevant. AI screening asks for them when someone
// is opened, because all lines of everyone would be too much at once. It's
// read with the person's own pass, and never asks the AI.
export async function POST(request: Request) {
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  if (!isId(body.id)) return answer({ error: "This request isn’t complete." }, 400);
  if (!(await getUser())) return answer({ error: LOGGED_OUT }, 401);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applications")
    .select("results:requirement_results (requirement_id, evidence), scoring:scorings (relevant_work)")
    .eq("id", body.id)
    .maybeSingle();
  if (error) return answer({ error: "The lines from the CV couldn’t be loaded." }, 500);
  if (!data) return answer({ error: "This person isn’t in this job any more." }, 404);
  const { results, scoring } = data as unknown as {
    results: { requirement_id: string; evidence: string | null }[];
    scoring: { relevant_work: Job[] } | null;
  };
  return answer({
    lines: Object.fromEntries(results.map((r) => [r.requirement_id, r.evidence])),
    relevant: scoring?.relevant_work ?? [],
  });
}
