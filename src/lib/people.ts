import { assessAll, type Assessed } from "./candidates";
import type { Application, CandidateStatus, Job, LibraryCv, Profile } from "./fake-data";

/**
 * What All CVs needs to know about someone to list them, invented or real.
 * Someone can apply for several jobs; they still show once, with a status for
 * each job.
 */
export type ListedPerson = {
  id: string;
  name: string;
  email: string | null;
  /** The most recent import or upload. */
  importedDaysAgo: number;
  cvCount: number;
  applications: { id: string; jobId: string; status: CandidateStatus }[];
};

/** An invented person, with what a pretend AI read from their CV. */
export type Person = {
  id: string;
  email: string;
  name: string;
  currentRole: string;
  city: string;
  years: number;
  /** The most recent import or upload. */
  importedDaysAgo: number;
  cvCount: number;
  scanned: boolean;
  profile: Profile;
  applications: Assessed[];
  /** Set when the CV is in All CVs but not in any job yet. */
  libraryId?: string;
};

/** Until the AI has read a CV in full, its skills come from the job it was scored for. */
export function fallbackProfile(name: string, apps: Assessed[], jobs: Job[]): Profile {
  const skills = new Set<string>();
  for (const app of apps) {
    const job = jobs.find((j) => j.id === app.jobId);
    job?.requirements.forEach((req, i) => {
      if (app.results[i] === "met") skills.add(req.label);
    });
  }
  return {
    education: "Not stated in the CV",
    level: null,
    skills: [...skills].slice(0, 6),
    file: { name: `${name.replace(/\s+/g, "_")}_CV.pdf`, type: "pdf", source: "email" },
  };
}

export function peopleFrom(
  applications: Application[],
  library: LibraryCv[],
  profiles: Record<string, Profile>,
  jobs: Job[],
): Person[] {
  const byEmail = new Map<string, Person>();
  const assessed = assessAll(applications, jobs);

  for (const app of assessed) {
    const person = byEmail.get(app.email);
    if (person) {
      person.applications.push(app);
      person.importedDaysAgo = Math.min(person.importedDaysAgo, app.importedDaysAgo);
      person.cvCount = Math.max(person.cvCount, app.cvCount);
      person.scanned ||= Boolean(app.scanned);
    } else {
      byEmail.set(app.email, {
        id: app.email,
        email: app.email,
        name: app.name,
        currentRole: app.currentRole,
        city: app.city,
        years: app.years,
        importedDaysAgo: app.importedDaysAgo,
        cvCount: app.cvCount,
        scanned: Boolean(app.scanned),
        profile: profiles[app.email] ?? fallbackProfile(app.name, [], jobs),
        applications: [app],
      });
    }
  }

  for (const cv of library) {
    if (byEmail.has(cv.email)) continue;
    byEmail.set(cv.email, {
      ...cv,
      id: cv.email,
      scanned: Boolean(cv.scanned),
      profile: profiles[cv.email] ?? fallbackProfile(cv.name, [], jobs),
      applications: [],
      libraryId: cv.id,
    });
  }

  const people = [...byEmail.values()];
  for (const person of people) {
    if (!profiles[person.email]) person.profile = fallbackProfile(person.name, person.applications, jobs);
    person.applications.sort((a, b) => a.importedDaysAgo - b.importedDaysAgo);
  }
  return people;
}

/** "Ayesha Siddiqui" becomes "AS". */
export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * A name from a CV file name, until the AI reads the CV itself:
 * "Sana_Ahmed_CV_final.pdf" becomes "Sana Ahmed".
 */
export function nameFromFile(fileName: string) {
  const words = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .split(/[\s_\-.()]+/)
    .filter((w) => w && !/^(cv|resume|résumé|curriculum|vitae|final|updated|new|latest|scan|copy|v\d+|\d+)$/i.test(w));
  if (words.length === 0) return "";
  return words
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function emailFromName(name: string) {
  const local = name.toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/).join(".");
  return `${local || "candidate"}@example.com`;
}

/** "2.4 MB" or "830 KB". */
export function fileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
