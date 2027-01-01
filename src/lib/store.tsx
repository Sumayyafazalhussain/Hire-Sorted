"use client";

// A shared in-memory store, so a decision made on one screen shows on the
// others. The person, the workspace, the jobs and the Inbox come from the
// database, and so do the people in All CVs and on the Dashboard, which those
// pages load themselves. Scores and sent emails aren't connected to the
// database yet. While developing, a switch can fill the screens with invented
// data instead, which is never saved.

import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";
import type { AiKeyStart } from "./ai-key";
import { resultFromSeed, resultsFromSeed } from "./candidates";
import { fillIn, valuesFor } from "./emails";
import {
  applications as seedApplications,
  defaultSettings,
  defaultWorkspace,
  emailTemplates,
  inboxEmails as seedEmails,
  jobs as seedJobs,
  library as seedLibrary,
  profiles as seedProfiles,
  sentEmailSeeds,
  TODAY,
  type Application,
  type CandidateStatus,
  type EmailTemplate,
  type FileType,
  type Job,
  type JobStatus,
  type LibraryCv,
  type Profile,
  type SentEmail,
  type Settings,
  type Workspace,
} from "./fake-data";
import type { InboxStart, LoadedEmail } from "./inbox";
import { useClock } from "./local-day";
import { emailFromName, nameFromFile } from "./people";

export type StoredEmail = LoadedEmail;
/** How a pretend import of invented data can end. */
type PretendOutcome = "imported" | "merged" | "unreadable" | "not-cv";
export type User = { name: string; email: string };

type State = {
  user: User;
  settings: Settings;
  workspace: Workspace;
  jobs: Job[];
  applications: Application[];
  emails: StoredEmail[];
  /** CVs in All CVs that are not in any job yet. */
  library: LibraryCv[];
  /** What the AI read from each person's CV, by email address. */
  profiles: Record<string, Profile>;
  templates: EmailTemplate[];
  sent: SentEmail[];
};

export type ImportPlan = {
  jobId: string;
  newApplications: Application[];
  /** Existing candidates who sent another CV: keep one candidate, store both CVs. */
  merged: string[];
  outcomes: Record<string, PretendOutcome>;
  links: number;
  unreadable: number;
  notCv: number;
  noAttachment: number;
};

export type UploadFile = { name: string; type: FileType };

export type UploadPlan = {
  jobId: string | null;
  newApplications: Application[];
  newLibrary: LibraryCv[];
  newProfiles: Record<string, Profile>;
  /** People who were already in All CVs: one person, every CV stored. `files` is how many came in this upload. */
  merged: { email: string; name: string; files: number }[];
  added: string[];
  /** New people with more than one file in this upload: one person, every CV stored. */
  repeated: string[];
};

/** Everything HireSorted holds about one person, kept for Undo. */
export type DeletedPerson = {
  applications: Application[];
  library: LibraryCv[];
  profile?: Profile;
  sent: SentEmail[];
  /** Their Inbox emails as they were, marked imported, so Undo can mark them again. */
  emails: StoredEmail[];
};

/**
 * Whether an email can be imported: it has a file, and it isn't imported or
 * waiting for that already. A CV sent as a link can't, and neither can one
 * that couldn't be read. When it didn't work, it can be tried again.
 */
export const canBeImported = (e: StoredEmail) =>
  !e.imported && !e.waiting && e.attachments.length > 0 && (!e.outcome || e.outcome === "failed" || e.outcome === "gone");

/** An email that became a candidate, or added a CV to one. */
const madeCandidate = (e: StoredEmail) => e.outcome === "imported" || e.outcome === "merged";

export type NewEmail = Omit<SentEmail, "id" | "status" | "daysAgo" | "time">;

type Action =
  | { type: "setStatus"; changes: Record<string, CandidateStatus> }
  | { type: "saveJob"; job: Job }
  | { type: "setJobStatus"; jobId: string; status: JobStatus }
  | { type: "deleteJob"; jobId: string; movedToLibrary: LibraryCv[] }
  | { type: "applyImport"; plan: ImportPlan }
  | { type: "removeEmails"; ids: string[] }
  | { type: "restoreEmails"; emails: StoredEmail[] }
  | { type: "setWorkspace"; workspace: Workspace }
  | { type: "setUser"; user: User }
  | { type: "setSettings"; settings: Settings }
  | { type: "addApplication"; application: Application }
  | { type: "applyUpload"; plan: UploadPlan }
  | { type: "deletePerson"; email: string }
  | { type: "restorePerson"; person: DeletedPerson; email: string }
  | { type: "saveTemplate"; template: EmailTemplate }
  | { type: "deleteTemplate"; id: string }
  | { type: "insertTemplate"; template: EmailTemplate; index: number }
  | { type: "queueEmails"; emails: SentEmail[] }
  | { type: "setEmailStatus"; ids: string[]; status: SentEmail["status"]; onlyIf?: SentEmail["status"] }
  | { type: "cancelEmails"; ids: string[] }
  | { type: "resetWorkspace" };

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
    case "deleteJob":
      return {
        ...state,
        jobs: state.jobs.filter((j) => j.id !== action.jobId),
        applications: state.applications.filter((a) => a.jobId !== action.jobId),
        library: [...action.movedToLibrary, ...state.library],
      };
    case "removeEmails": {
      // Only the emails go. Candidates imported from them stay.
      const ids = new Set(action.ids);
      return { ...state, emails: state.emails.filter((e) => !ids.has(e.id)) };
    }
    case "restoreEmails": {
      const present = new Set(state.emails.map((e) => e.id));
      return { ...state, emails: [...action.emails.filter((e) => !present.has(e.id)), ...state.emails] };
    }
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
    case "setUser":
      return { ...state, user: action.user };
    case "setSettings":
      return { ...state, settings: action.settings };
    case "addApplication":
      return {
        ...state,
        applications: [action.application, ...state.applications],
        library: state.library.filter((cv) => cv.email !== action.application.email),
      };
    case "applyUpload": {
      const { plan } = action;
      const merged = new Map(plan.merged.map((m) => [m.email, m.files]));
      const joining = new Set(plan.newApplications.map((a) => a.email));
      return {
        ...state,
        applications: [
          ...plan.newApplications,
          ...state.applications.map((a) => (merged.has(a.email) ? { ...a, cvCount: a.cvCount + (merged.get(a.email) ?? 0) } : a)),
        ],
        library: [
          ...plan.newLibrary,
          ...state.library
            .filter((cv) => !joining.has(cv.email))
            .map((cv) => (merged.has(cv.email) ? { ...cv, cvCount: cv.cvCount + (merged.get(cv.email) ?? 0) } : cv)),
        ],
        profiles: { ...state.profiles, ...plan.newProfiles },
      };
    }
    case "deletePerson": {
      const profiles = { ...state.profiles };
      delete profiles[action.email];
      const appIds = new Set(state.applications.filter((a) => a.email === action.email).map((a) => a.id));
      return {
        ...state,
        applications: state.applications.filter((a) => a.email !== action.email),
        library: state.library.filter((cv) => cv.email !== action.email),
        profiles,
        sent: state.sent.filter((s) => !appIds.has(s.applicationId) && s.to.email !== action.email),
        // Their emails can be imported again.
        emails: state.emails.map((e) =>
          e.from.email === action.email && madeCandidate(e) ? { ...e, imported: false, outcome: undefined } : e,
        ),
      };
    }
    case "restorePerson":
      return {
        ...state,
        applications: [...action.person.applications, ...state.applications],
        library: [...action.person.library, ...state.library],
        profiles: action.person.profile
          ? { ...state.profiles, [action.email]: action.person.profile }
          : state.profiles,
        sent: [...action.person.sent, ...state.sent],
        emails: state.emails.map((e) => action.person.emails.find((old) => old.id === e.id) ?? e),
      };
    case "saveTemplate": {
      const exists = state.templates.some((t) => t.id === action.template.id);
      return {
        ...state,
        templates: exists
          ? state.templates.map((t) => (t.id === action.template.id ? action.template : t))
          : [...state.templates, action.template],
      };
    }
    case "deleteTemplate":
      return { ...state, templates: state.templates.filter((t) => t.id !== action.id) };
    case "insertTemplate": {
      const templates = [...state.templates];
      templates.splice(action.index, 0, action.template);
      return { ...state, templates };
    }
    case "queueEmails":
      return { ...state, sent: [...action.emails, ...state.sent] };
    case "setEmailStatus": {
      const ids = new Set(action.ids);
      return {
        ...state,
        sent: state.sent.map((s) =>
          ids.has(s.id) && (!action.onlyIf || s.status === action.onlyIf) ? { ...s, status: action.status } : s,
        ),
      };
    }
    case "cancelEmails": {
      // Only emails still waiting to go out can be cancelled.
      const ids = new Set(action.ids);
      return { ...state, sent: state.sent.filter((s) => !(ids.has(s.id) && s.status === "sending")) };
    }
    case "resetWorkspace":
      return {
        ...emptyState(),
        user: state.user,
      };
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

// Pretend AI: what it "reads" from an uploaded CV. The same file always
// gives the same person.
const roles = [
  "Executive at Ravi Textiles",
  "Coordinator at Saddar Motors",
  "Assistant at Clifton Clinics",
  "Officer at Margalla Foods",
  "Associate at Indus Digital",
  "Team member at Bazaar Hub",
];
const cities = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan"];

/**
 * Invented names for CVs whose file name has no name in it, such as
 * "scan-0042.jpg". The real AI reads the name from the CV itself.
 */
const readNames = ["Nida Farooq", "Usman Tariq", "Mahnoor Aslam", "Faisal Qureshi", "Saba Javed", "Danish Rafiq", "Amna Yousaf", "Haris Mehmood"];

function seedOf(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Works out what uploading these files would do. */
/** An invented name nobody in the workspace has, so it never merges by mistake. */
function inventName(key: string, state: State, taken: Set<string>) {
  const used = new Set([...state.applications, ...state.library].map((p) => p.name.toLowerCase()));
  const start = seedOf(key) % readNames.length;
  for (let k = 0; k < readNames.length; k++) {
    const name = readNames[(start + k) % readNames.length];
    if (!used.has(name.toLowerCase()) && !taken.has(name.toLowerCase())) return name;
  }
  return `${readNames[start]} ${taken.size + 2}`;
}

export function planUpload(state: State, files: UploadFile[], jobId: string | null): UploadPlan {
  const job = jobId ? state.jobs.find((j) => j.id === jobId) : undefined;
  const plan: UploadPlan = { jobId: job ? job.id : null, newApplications: [], newLibrary: [], newProfiles: {}, merged: [], added: [], repeated: [] };
  const seen = new Set<string>();

  files.forEach((file, i) => {
    const found = nameFromFile(file.name);
    const name = found || inventName(file.name + i, state, seen);
    const lower = name.toLowerCase();
    const known =
      state.applications.find((a) => a.name.toLowerCase() === lower) ??
      state.library.find((cv) => cv.name.toLowerCase() === lower);

    // A new person with a second file in this upload: one person, every CV stored.
    if (!known && seen.has(lower)) {
      const email = emailFromName(name);
      const entry = plan.newApplications.find((a) => a.email === email) ?? plan.newLibrary.find((cv) => cv.email === email);
      if (entry) entry.cvCount++;
      if (!plan.repeated.includes(name)) plan.repeated.push(name);
      return;
    }

    // Someone already in All CVs: keep one person and store every CV.
    if (known) {
      const email = known.email;
      const already = plan.merged.find((m) => m.email === email);
      if (already) already.files++;
      else plan.merged.push({ email, name, files: 1 });
      const joined = plan.newApplications.find((a) => a.email === email);
      if (joined) joined.cvCount++;
      if (job && !joined && !state.applications.some((a) => a.email === email && a.jobId === job.id)) {
        const base = state.applications.find((a) => a.email === email) ?? state.library.find((cv) => cv.email === email);
        if (base) {
          plan.newApplications.push({
            id: `up-${seedOf(email + job.id)}`,
            name: base.name,
            email,
            currentRole: base.currentRole,
            city: base.city,
            years: base.years,
            jobId: job.id,
            results: resultsFromSeed(email, job),
            status: "new",
            importedDaysAgo: 0,
            cvCount: base.cvCount + 1,
          });
        }
      }
      return;
    }

    seen.add(lower);
    const seed = seedOf(file.name);
    const email = emailFromName(name);
    const person = {
      name,
      email,
      currentRole: roles[seed % roles.length],
      city: cities[(seed >>> 3) % cities.length],
      years: (seed >>> 5) % 7,
      importedDaysAgo: 0,
      scanned: file.type === "image",
      cvCount: 1,
    };
    plan.added.push(name);
    plan.newProfiles[email] = {
      education: "Not stated in the CV",
      level: null,
      skills: job ? job.requirements.filter((_, r) => resultsFromSeed(email, job)[r] === "met").map((r) => r.label).slice(0, 5) : [],
      file: { name: file.name, type: file.type, source: "upload" },
    };
    if (job) {
      plan.newApplications.push({ ...person, id: `up-${seed}`, jobId: job.id, results: resultsFromSeed(email, job), status: "new" });
    } else {
      plan.newLibrary.push({ ...person, id: `lib-${seed}` });
    }
  });
  return plan;
}

type Store = State & {
  /** Development only: the screens show invented data, and nothing is saved. */
  invented: boolean;
  /** Admins can change the company's settings. */
  isAdmin: boolean;
  /** The day it is for the person looking. Invented data has its own fixed day. */
  today: Date;
  setStatus: (changes: Record<string, CandidateStatus>) => void;
  // These three change invented jobs, in memory. Real jobs are saved with the
  // server actions in jobs/actions.ts and come back from the database.
  saveJob: (job: Job) => void;
  setJobStatus: (jobId: string, status: JobStatus) => void;
  deleteJob: (jobId: string) => void;
  planImport: (emailIds: string[], jobId: string) => ImportPlan;
  applyImport: (plan: ImportPlan) => void;
  // These change invented emails, in memory. Real ones are changed with the
  // actions in inbox/actions.ts and come back from the database.
  /** Removes emails from HireSorted. Returns them, for Undo. */
  removeEmails: (ids: string[]) => StoredEmail[];
  restoreEmails: (emails: StoredEmail[]) => void;
  setWorkspace: (workspace: Workspace) => void;
  setUser: (user: User) => void;
  setSettings: (settings: Settings) => void;
  /** Adds someone from All CVs to a job, where the AI scores their CV. */
  addToJob: (email: string, jobId: string) => Application | undefined;
  planUpload: (files: UploadFile[], jobId: string | null) => UploadPlan;
  applyUpload: (plan: UploadPlan) => void;
  deletePerson: (email: string) => DeletedPerson;
  restorePerson: (email: string, person: DeletedPerson) => void;
  saveTemplate: (template: EmailTemplate) => void;
  deleteTemplate: (id: string) => { template: EmailTemplate; index: number } | undefined;
  restoreTemplate: (template: EmailTemplate, index: number) => void;
  /** Queues emails. They go out a few seconds apart, so there is time to undo. */
  sendEmails: (emails: NewEmail[]) => string[];
  cancelEmails: (ids: string[]) => void;
  retryEmail: (id: string) => void;
  resetWorkspace: () => void;
};

const StoreContext = createContext<Store | null>(null);

/** The invented sent emails, signed with the real name and company. */
function buildSent(company: string, yourName: string): SentEmail[] {
  return sentEmailSeeds.flatMap((seed) => {
    const app = seedApplications.find((a) => a.id === seed.applicationId);
    const job = seedJobs.find((j) => j.id === app?.jobId);
    const template = emailTemplates.find((t) => t.id === seed.templateId);
    if (!app || !job) return [];
    const values = valuesFor(app, job, company, yourName);
    return [
      {
        id: seed.id,
        applicationId: app.id,
        to: { name: app.name, email: app.email },
        jobId: job.id,
        templateId: seed.templateId,
        source: seed.source,
        subject: fillIn(seed.subject ?? template?.subject ?? "", values),
        body: fillIn(seed.body ?? template?.body ?? "", values),
        daysAgo: seed.daysAgo,
        time: seed.time,
        status: seed.status,
      },
    ];
  });
}

function emptyState(): State {
  return {
    user: { name: "", email: "" },
    // A new workspace has no AI key yet.
    settings: { ...defaultSettings, ai: null },
    workspace: { name: "", industry: "", size: "", country: "Pakistan", inbox: { mode: "manual", email: "" } },
    jobs: [],
    applications: [],
    emails: [],
    library: [],
    profiles: {},
    templates: emailTemplates.filter((t) => t.builtIn),
    sent: [],
  };
}

/** Development only: the invented jobs, candidates and emails. */
function inventedState(start: StoreStart): State {
  return {
    user: { name: "", email: "" },
    settings: defaultSettings,
    workspace: defaultWorkspace,
    jobs: seedJobs,
    applications: seedApplications,
    emails: seedEmails.map((e) => (e.imported ? { ...e, outcome: "imported" as const } : e)),
    library: seedLibrary,
    profiles: seedProfiles,
    templates: emailTemplates,
    sent: buildSent(start.workspace.name, start.user.name),
  };
}

/** What the server knows when the app opens: the real person and workspace. */
export type StoreStart = {
  user: User;
  workspace: Omit<Workspace, "inbox">;
  retentionMonths: number;
  /** The workspace's jobs from the database. Empty when `invented` is on. */
  jobs: Job[];
  /** The connected inbox and its emails. Null when `invented` is on. */
  inbox: InboxStart | null;
  /** The AI key, without the key itself. Null when there is none, or `invented` is on. */
  ai: AiKeyStart | null;
  isAdmin: boolean;
  /** Development only: fill the screens with invented jobs and candidates. */
  invented: boolean;
};

function startingState(start: StoreStart): State {
  const base = start.invented ? inventedState(start) : emptyState();
  return {
    ...base,
    user: start.user,
    workspace: { ...start.workspace, inbox: base.workspace.inbox },
    settings: { ...base.settings, retentionMonths: start.retentionMonths },
  };
}

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

let emailCounter = 0;

export function StoreProvider({ start, children }: { start: StoreStart; children: ReactNode }) {
  const [memory, dispatch] = useReducer(reducer, start, startingState);
  const { invented, isAdmin, jobs, inbox, ai } = start;
  const clock = useClock(inbox?.loadedAt ?? "2026-12-30T00:00:00Z");
  const { today } = clock;
  const day = today.getTime();
  // Real jobs and emails are never copied into memory: every screen shows the
  // list the server sent last, which is fresh after each change.
  const state = useMemo<State>(
    () => {
      if (invented) return memory;
      return {
        ...memory,
        jobs,
        settings: { ...memory.settings, ai: ai && { ...ai, addedDaysAgo: clock.daysAgo(ai.addedAt) } },
        workspace: {
          ...memory.workspace,
          inbox: inbox?.connection
            ? { mode: "connected", email: inbox.connection.email, details: inbox.connection.details }
            : { mode: "manual", email: "" },
        },
        emails: (inbox?.emails ?? []).map((e) =>
          e.receivedAt ? { ...e, daysAgo: clock.daysAgo(e.receivedAt), time: clock.time(e.receivedAt) } : e,
        ),
      };
    },
    // The clock's functions only change with the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, invented, jobs, inbox, ai, day],
  );
  const store = useMemo<Store>(
    () => ({
      ...state,
      invented,
      isAdmin,
      today: invented ? TODAY : new Date(day),
      setStatus: (changes) => dispatch({ type: "setStatus", changes }),
      saveJob: (job) => dispatch({ type: "saveJob", job }),
      setJobStatus: (jobId, status) => dispatch({ type: "setJobStatus", jobId, status }),
      deleteJob: (jobId) => {
        const applications = state.applications.filter((a) => a.jobId === jobId);
        // Everyone keeps their CV in All CVs: people in no other job move to the list of CVs.
        const elsewhere = new Set(state.applications.filter((a) => a.jobId !== jobId).map((a) => a.email));
        const inLibrary = new Set(state.library.map((cv) => cv.email));
        const movedToLibrary: LibraryCv[] = [];
        for (const a of applications) {
          if (elsewhere.has(a.email) || inLibrary.has(a.email) || movedToLibrary.some((cv) => cv.email === a.email)) continue;
          movedToLibrary.push({
            id: `lib-${a.id}`,
            name: a.name,
            email: a.email,
            currentRole: a.currentRole,
            city: a.city,
            years: a.years,
            importedDaysAgo: a.importedDaysAgo,
            scanned: a.scanned,
            cvCount: a.cvCount,
          });
        }
        dispatch({ type: "deleteJob", jobId, movedToLibrary });
      },
      planImport: (emailIds, jobId) => planImport(state, emailIds, jobId),
      applyImport: (plan) => dispatch({ type: "applyImport", plan }),
      removeEmails: (ids) => {
        const wanted = new Set(ids);
        const removed = state.emails.filter((e) => wanted.has(e.id));
        dispatch({ type: "removeEmails", ids });
        return removed;
      },
      restoreEmails: (emails) => dispatch({ type: "restoreEmails", emails }),
      setWorkspace: (workspace) => dispatch({ type: "setWorkspace", workspace }),
      setUser: (user) => dispatch({ type: "setUser", user }),
      setSettings: (settings) => dispatch({ type: "setSettings", settings }),
      addToJob: (email, jobId) => {
        const job = state.jobs.find((j) => j.id === jobId);
        const base = state.applications.find((a) => a.email === email) ?? state.library.find((cv) => cv.email === email);
        if (!job || !base || state.applications.some((a) => a.email === email && a.jobId === jobId)) return undefined;
        const application: Application = {
          id: `add-${seedOf(email + jobId)}`,
          name: base.name,
          email,
          currentRole: base.currentRole,
          city: base.city,
          years: base.years,
          jobId,
          results: resultsFromSeed(email, job),
          status: "new",
          importedDaysAgo: 0,
          scanned: base.scanned,
          cvCount: base.cvCount,
        };
        dispatch({ type: "addApplication", application });
        return application;
      },
      planUpload: (files, jobId) => planUpload(state, files, jobId),
      applyUpload: (plan) => dispatch({ type: "applyUpload", plan }),
      deletePerson: (email) => {
        const appIds = new Set(state.applications.filter((a) => a.email === email).map((a) => a.id));
        const person: DeletedPerson = {
          applications: state.applications.filter((a) => a.email === email),
          library: state.library.filter((cv) => cv.email === email),
          profile: state.profiles[email],
          sent: state.sent.filter((s) => appIds.has(s.applicationId) || s.to.email === email),
          emails: state.emails.filter((e) => e.from.email === email && madeCandidate(e)),
        };
        dispatch({ type: "deletePerson", email });
        return person;
      },
      restorePerson: (email, person) => dispatch({ type: "restorePerson", email, person }),
      saveTemplate: (template) => dispatch({ type: "saveTemplate", template }),
      deleteTemplate: (id) => {
        const index = state.templates.findIndex((t) => t.id === id);
        if (index < 0) return undefined;
        dispatch({ type: "deleteTemplate", id });
        return { template: state.templates[index], index };
      },
      restoreTemplate: (template, index) => dispatch({ type: "insertTemplate", template, index }),
      sendEmails: (emails) => {
        const time = nowTime();
        const queued: SentEmail[] = emails.map((email) => ({
          ...email,
          id: `sent-${++emailCounter}`,
          status: "sending",
          daysAgo: 0,
          time,
        }));
        dispatch({ type: "queueEmails", emails: queued });
        // Nothing real is sent yet. They go out one by one after the Undo
        // message has had time to show.
        queued.forEach((email, i) => {
          setTimeout(
            () => dispatch({ type: "setEmailStatus", ids: [email.id], status: "sent", onlyIf: "sending" }),
            7000 + i * 1200,
          );
        });
        return queued.map((e) => e.id);
      },
      cancelEmails: (ids) => dispatch({ type: "cancelEmails", ids }),
      retryEmail: (id) => {
        dispatch({ type: "setEmailStatus", ids: [id], status: "sending" });
        setTimeout(() => dispatch({ type: "setEmailStatus", ids: [id], status: "sent", onlyIf: "sending" }), 2500);
      },
      resetWorkspace: () => dispatch({ type: "resetWorkspace" }),
    }),
    [state, invented, isAdmin, day],
  );
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
