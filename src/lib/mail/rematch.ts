import "server-only";

import { openInboxStore } from "./inbox-store";
import { openJobs } from "./load-emails";
import { matchJob } from "./match-job";

type Row = {
  id: string;
  subject: string;
  attachments: { name: string }[];
  job_id: string | null;
  match: "strong" | "possible" | null;
  matched_in: "subject" | "file" | "text" | null;
};

/**
 * Works out again which job each email is for, after a job was added,
 * changed, closed or deleted. It uses the subjects and file names. The text
 * isn't stored, so the next check reads the last 90 days again for the rest.
 *
 * The job is already saved when this runs, so a problem here is only noted:
 * the next check puts it right.
 */
export async function rematchEmails(): Promise<void> {
  try {
    const store = await openInboxStore();
    if (!store) return;
    const emails = await store.emailsToMatch<Row>();
    if (emails.length === 0) return;
    const jobs = await openJobs(store.workspaceId);
    const open = new Set(jobs.map((job) => job.id));

    const changes = emails.flatMap((email) => {
      const found = matchJob({ subject: email.subject, files: email.attachments.map((file) => file.name) }, jobs);
      // The text named the job, and we can't read it now. Keep that, unless
      // that job is gone or the subject names one.
      const fromText = email.matched_in === "text" && (email.match !== "strong" || (email.job_id !== null && open.has(email.job_id)));
      if (fromText && found.match !== "strong") return [];
      if (found.jobId === email.job_id && found.match === email.match && found.matchedIn === email.matched_in) return [];
      return [{ id: email.id, job_id: found.jobId, match: found.match, matched_in: found.matchedIn }];
    });
    for (let i = 0; i < changes.length; i += 500) await store.updateMatches(changes.slice(i, i + 500));
  } catch {
    console.error("Inbox: the emails weren't matched again. The next check does it.");
  }
}
