"use client";

// A shared in-memory store for the fake data, so a decision made on one
// screen shows on the others. It starts fresh when the page is reloaded.
// The database replaces this in a later step.

import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";
import { resultFromSeed, resultsFromSeed } from "./candidates";
import {
  applications as seedApplications,
  defaultWorkspace,
  inboxEmails as seedEmails,
  jobs as seedJobs,
  type Application,
  type CandidateStatus,
  type InboxEmail,
  type Job,
  type JobStatus,
  type Workspace,
} from "./fake-data";

export type EmailOutcome = "imported" | "merged" | "unreadable" | "not-cv";
export type StoredEmail = InboxEmail & { outcome?: EmailOutcome };

type State = {
  workspace: Workspace;
  jobs: Job[];
  applications: Application[];
  emails: StoredEmail[];
};

export type ImportPlan = {
  jobId: string;
  newApplications: Application[];
  /** Existing candidates who sent another CV: keep one candidate, store both CVs. */
  merged: string[];
  outcomes: Record<string, EmailOutcome>;
  links: number;
  unreadable: number;
  notCv: number;
  noAttachment: number;
};

type Action =
  | { type: "setStatus"; changes: Record<string, CandidateStatus> }
  | { type: "saveJob"; job: Job }
  | { type: "setJobStatus"; jobId: string; status: JobStatus }
  | { type: "applyImport"; plan: ImportPlan }
  | { type: "setWorkspace"; workspace: Workspace };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "setStatus":
      return {
        ...state,
        applications: state.applications.map((a) =>
          action.changes[a.id] ? { ...a, status: action.changes[a.id] } : a,
        ),
      };
    case "saveJob": {
      const old = state.jobs.find((j) => j.id === action.job.id);
      if (!old) return { ...state, jobs: [action.job, ...state.jobs] };
      // Keep each candidate's results lined up with the edited requirements.
      // A new requirement gets a result as if the AI had read the CV again.
      const oldIds = old.requirements.map((req) => req.id);
      return {
        ...state,
        jobs: state.jobs.map((j) => (j.id === action.job.id ? action.job : j)),
        applications: state.applications.map((a) =>
          a.jobId !== action.job.id
            ? a
            : {
                ...a,
                results: action.job.requirements.map((req) => {
                  const i = oldIds.indexOf(req.id);
                  return i >= 0 ? (a.results[i] ?? "missing") : resultFromSeed(a.id, req);
                }),
              },
        ),
      };
    }
    case "setJobStatus":
      return {
        ...state,
        jobs: state.jobs.map((j) => (j.id === action.jobId ? { ...j, status: action.status } : j)),
      };
    case "applyImport": {
      const { plan } = action;
      const mergedIds = new Set(plan.merged);
      return {
        ...state,
        applications: [
          ...plan.newApplications,
          ...state.applications.map((a) =>
            mergedIds.has(a.id) ? { ...a, cvCount: a.cvCount + 1 } : a,
          ),
        ],
        emails: state.emails.map((e) =>
          plan.outcomes[e.id] ? { ...e, imported: true, outcome: plan.outcomes[e.id] } : e,
        ),
      };
    }
    case "setWorkspace":
      return { ...state, workspace: action.workspace };
  }
}

/** Works out what importing these emails into a job would do. */
export function planImport(state: State, emailIds: string[], jobId: string): ImportPlan {
  const job = state.jobs.find((j) => j.id === jobId);
  const plan: ImportPlan = {
    jobId,
    newApplications: [],
    merged: [],
    outcomes: {},
    links: 0,
    unreadable: 0,
    notCv: 0,
    noAttachment: 0,
  };
  if (!job) return plan;

  for (const id of emailIds) {
    const email = state.emails.find((e) => e.id === id);
    if (!email || email.imported) continue;
    if (email.problem === "link") {
      plan.links++;
      continue;
    }
    if (email.attachments.length === 0) {
      plan.noAttachment++;
      continue;
    }
    if (email.problem === "unreadable") {
      plan.unreadable++;
      plan.outcomes[id] = "unreadable";
      continue;
    }
    if (email.problem === "not-cv") {
      plan.notCv++;
      plan.outcomes[id] = "not-cv";
      continue;
    }
    // The same person applying twice for this job stays one candidate.
    const existing =
      state.applications.find((a) => a.id === email.duplicateOf && a.jobId === jobId) ??
      state.applications.find((a) => a.email === email.from.email && a.jobId === jobId);
    if (existing) {
      plan.merged.push(existing.id);
      plan.outcomes[id] = "merged";
      continue;
    }
    const c = email.candidate;
    const results =
      c?.results && email.jobId === jobId && c.results.length === job.requirements.length
        ? c.results
        : resultsFromSeed(email.id, job);
    plan.newApplications.push({
      id: `imp-${email.id}-${jobId}`,
      name: email.from.name,
      email: email.from.email,
      currentRole: c?.currentRole ?? "Role not stated in the CV",
      city: c?.city ?? "City not stated",
      jobId,
      years: c?.years ?? 0,
      results,
      status: "new",
      importedDaysAgo: 0,
      scanned: email.scanned,
      cvCount: 1,
    });
    plan.outcomes[id] = "imported";
  }
  return plan;
}

type Store = State & {
  setStatus: (changes: Record<string, CandidateStatus>) => void;
  saveJob: (job: Job) => void;
  setJobStatus: (jobId: string, status: JobStatus) => void;
  planImport: (emailIds: string[], jobId: string) => ImportPlan;
  applyImport: (plan: ImportPlan) => void;
  setWorkspace: (workspace: Workspace) => void;
};

const StoreContext = createContext<Store | null>(null);

const initialState: State = {
  workspace: defaultWorkspace,
  jobs: seedJobs,
  applications: seedApplications,
  emails: seedEmails.map((e) => (e.imported ? { ...e, outcome: "imported" as const } : e)),
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const store = useMemo<Store>(
    () => ({
      ...state,
      setStatus: (changes) => dispatch({ type: "setStatus", changes }),
      saveJob: (job) => dispatch({ type: "saveJob", job }),
      setJobStatus: (jobId, status) => dispatch({ type: "setJobStatus", jobId, status }),
      planImport: (emailIds, jobId) => planImport(state, emailIds, jobId),
      applyImport: (plan) => dispatch({ type: "applyImport", plan }),
      setWorkspace: (workspace) => dispatch({ type: "setWorkspace", workspace }),
    }),
    [state],
  );
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
