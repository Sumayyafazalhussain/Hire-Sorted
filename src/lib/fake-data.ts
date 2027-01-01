// Fake data for the design step. Every person, company and email here is
// invented. Email addresses use example.com, which can never reach a real
// person. This file goes away once the screens read from the database.

import type { HoldReason } from "./ai/readings";
import type { AiProviderId } from "./ai-providers";
import type { MailProblem } from "./mail/problems";

export type JobStatus = "open" | "closed";
export type RequirementKind = "must" | "nice";

export type Requirement = {
  id: string;
  label: string;
  kind: RequirementKind;
  /** Lines from CVs that prove it. The highlighted part is in [[brackets]]. */
  met: string[];
  partly: string[];
};

export type Job = {
  id: string;
  code: string;
  title: string;
  city: string;
  status: JobStatus;
  /** When a real job was added. Invented jobs have createdDaysAgo instead. */
  createdAt?: string;
  /** Days before the invented TODAY. */
  createdDaysAgo?: number;
  experience: { min: number; max: number };
  description: string;
  requirements: Requirement[];
  /** Counted by the database for real jobs. For invented ones the app counts. */
  counts?: { total: number; notReviewed: number; shortlisted: number };
};

/** "check" is when the AI says it's there, but its proof isn't in the CV. */
export type Result = "met" | "partly" | "missing" | "check";

export type CandidateStatus =
  | "new"
  | "shortlisted"
  | "pending"
  | "hired"
  | "rejected"
  | "saved";

export type Application = {
  id: string;
  name: string;
  email: string;
  currentRole: string;
  city: string;
  jobId: string;
  /** Years of relevant experience, as read from the CV. */
  years: number;
  /** One result per job requirement, in the same order. */
  results: Result[];
  status: CandidateStatus;
  /** Days before "today" that the CV was imported. 0 means today. */
  importedDaysAgo: number;
  /** Saved for a future role from an earlier job. */
  savedEarlier?: boolean;
  /** The CV was a scan or photo, read with text recognition. */
  scanned?: boolean;
  /** How many CV files this person sent. */
  cvCount: number;
};

export type FileType = "pdf" | "word" | "image";

export type InboxEmail = {
  id: string;
  from: { name: string; email: string };
  subject: string;
  /** When a real email arrived. The next two are worked out from it, by the clock of the person looking. */
  receivedAt?: string;
  daysAgo: number;
  time: string;
  attachments: { name: string; type: FileType }[];
  /** The job the subject or file name points to. */
  jobId: string | null;
  /** strong: the job title or code was found. possible: a vague email. */
  match: "strong" | "possible" | null;
  /** Problems found when the CV is read. */
  problem?: "link" | "unreadable" | "not-cv";
  scanned?: boolean;
  /** Same person as an existing candidate. */
  duplicateOf?: string;
  imported: boolean;
  /** What the AI reads from the CV when it is imported. */
  candidate?: { currentRole: string; city: string; years: number; results?: Result[] };
};

/** What's known about a real connected inbox. Never the password. */
export type InboxDetails = {
  host: string;
  smtpHost: string;
  smtpPort: number;
  lastCheckedAt: string | null;
  /** Why the last check didn't work. */
  problem: MailProblem | null;
  /** Emails with a PDF or Word file that weren't added, because nothing said it's a CV. */
  skippedFiles: number;
  /** Set when the first check stopped at 500 emails. Older ones weren't read. */
  checkedBackTo: string | null;
  /** Older emails that don't fit on the screen. */
  hiddenEmails: number;
};

/** Fake data uses a fixed "today", so the dates always look the same. */
export const TODAY = new Date(Date.UTC(2026, 11, 30));

export const currentUser = {
  name: "Ayesha Siddiqui",
  initials: "AS",
  email: "ayesha.siddiqui@example.com",
};

export const defaultWorkspace = {
  name: "Chenab Logistics",
  industry: "Logistics and transport",
  size: "51–200",
  country: "Pakistan",
  inbox: { mode: "connected", email: "careers@example.com" } as {
    mode: "connected" | "manual";
    email: string;
    /** Only for a real inbox. The invented one has none. */
    details?: InboxDetails;
  },
};

export type Workspace = typeof defaultWorkspace;

/** Things a CV can't prove. They show as "Check in interview". */
export const interviewChecks = ["Spoken English"];

export const jobs: Job[] = [
  {
    id: "mern-01",
    code: "MERN-01",
    title: "MERN Stack Developer",
    city: "Lahore",
    status: "open",
    createdDaysAgo: 24,
    experience: { min: 2, max: 4 },
    description:
      "We are looking for a developer to build and look after our delivery tracking tools. You will work on the React front end and the Node.js services behind it, with a small team in Lahore.",
    requirements: [
      { id: "react", label: "React", kind: "must", met: ["[[Built and maintained a React dashboard]] used by 40 branch managers.", "[[Rebuilt the customer app in React]] with hooks and context.", "[[Two years building React front ends]] for online stores."], partly: ["[[Completed an online React course]] and built a to-do app."] },
      { id: "node", label: "Node.js and Express", kind: "must", met: ["[[Wrote REST APIs in Node.js and Express]] for the online ordering system.", "[[Built the Express back end]] for a delivery tracking app."], partly: ["[[Some Node.js scripting]] to automate monthly reports."] },
      { id: "mongo", label: "MongoDB", kind: "must", met: ["[[Designed MongoDB collections]] for 200,000 orders.", "[[Used MongoDB with Mongoose]] in three client projects."], partly: ["[[Used MongoDB for my final-year project]] at university."] },
      { id: "rest", label: "REST APIs", kind: "must", met: ["[[Designed and documented REST endpoints]] used by the mobile team.", "[[Integrated payment and SMS APIs]] into the checkout."], partly: ["[[Used third-party APIs]] in the front end."] },
      { id: "ts", label: "TypeScript", kind: "nice", met: ["[[Moved the front end from JavaScript to TypeScript]].", "[[All new code written in TypeScript]] since 2024."], partly: ["[[Learning TypeScript]] in side projects."] },
      { id: "cloud", label: "AWS or other cloud hosting", kind: "nice", met: ["[[Deployed Node services on AWS EC2 and S3]].", "[[Hosted apps on DigitalOcean]] behind Nginx."], partly: ["[[Basic experience with Vercel deployments]]."] },
      { id: "git", label: "Git and code reviews", kind: "nice", met: ["[[Reviewed pull requests]] for a team of five.", "[[Used Git flow and GitHub Actions]] every day."], partly: ["[[Uses Git]] for personal projects."] },
    ],
  },
  {
    id: "hro-02",
    code: "HRO-02",
    title: "HR Officer",
    city: "Karachi",
    status: "open",
    createdDaysAgo: 30,
    experience: { min: 1, max: 3 },
    description:
      "Join our Karachi office to run hiring, joining and employee records for our warehouse and office teams. You will be the first point of contact for staff questions.",
    requirements: [
      { id: "hiring", label: "Recruitment and interviews", kind: "must", met: ["[[Ran end-to-end hiring for 30 warehouse roles]] in 2025.", "[[Screened CVs and scheduled interviews]] for three departments."], partly: ["[[Helped arrange interviews]] during a summer internship."] },
      { id: "records", label: "Employee records and HR files", kind: "must", met: ["[[Kept personnel files for 250 staff]] up to date.", "[[Managed joining and exit paperwork]] for all new hires."], partly: ["[[Filed employee documents]] as an admin assistant."] },
      { id: "law", label: "Labour law basics", kind: "must", met: ["[[Advised managers on leave and overtime rules]] under provincial labour law.", "[[Handled social security registrations]] for new staff."], partly: ["[[Completed a short course on labour law]]."] },
      { id: "hris", label: "HR software", kind: "nice", met: ["[[Ran leave and attendance in a cloud HR system]].", "[[Set up employee profiles in the HR portal]] for 180 staff."], partly: ["[[Basic use of an HR portal]]."] },
      { id: "payroll", label: "Payroll support", kind: "nice", met: ["[[Prepared monthly payroll inputs]] for 180 staff."], partly: ["[[Checked overtime sheets]] before payroll."] },
      { id: "excel", label: "Excel reports", kind: "nice", met: ["[[Built Excel dashboards]] for turnover and time to hire."], partly: ["[[Everyday Excel]] for lists and tracking."] },
    ],
  },
  {
    id: "acc-03",
    code: "ACC-03",
    title: "Accounts Assistant",
    city: "Islamabad",
    status: "open",
    createdDaysAgo: 45,
    experience: { min: 1, max: 3 },
    description:
      "Help our finance team in Islamabad with daily bookkeeping, bank reconciliations and monthly tax filing.",
    requirements: [
      { id: "ledger", label: "Bookkeeping and ledgers", kind: "must", met: ["[[Kept the general ledger]] for a 60-person company.", "[[Posted daily vouchers and journal entries]]."], partly: ["[[Helped with month-end entries]] during articleship."] },
      { id: "recon", label: "Bank reconciliations", kind: "must", met: ["[[Reconciled six bank accounts every month]].", "[[Cleared old unreconciled items]] worth Rs 2 million."], partly: ["[[Prepared bank statements]] for the accountant to review."] },
      { id: "tax", label: "Sales tax and withholding filing", kind: "must", met: ["[[Filed monthly sales tax returns]] on the tax portal.", "[[Calculated and deposited withholding tax]] for vendors."], partly: ["[[Collected invoices for tax filing]]."] },
      { id: "erp", label: "Accounting software", kind: "nice", met: ["[[Daily use of QuickBooks]] for invoices and bills.", "[[Worked in SAP Business One]] for purchases."], partly: ["[[Familiar with Tally]]."] },
      { id: "audit", label: "Audit support", kind: "nice", met: ["[[Prepared schedules for the external auditors]]."], partly: ["[[Joined one stock count]] for the audit."] },
      { id: "degree", label: "B.Com or ACCA", kind: "nice", met: ["[[B.Com (Hons), 2022]].", "[[ACCA, 9 papers passed]]."], partly: ["[[ACCA in progress]], 3 papers passed."] },
    ],
  },
  {
    id: "csl-04",
    code: "CSL-04",
    title: "Customer Support Lead",
    city: "Lahore",
    status: "open",
    createdDaysAgo: 9,
    experience: { min: 3, max: 5 },
    description:
      "Lead our customer support team in Lahore across chat, phone and email. You will coach agents, keep reply times low and improve our help articles.",
    requirements: [
      { id: "lead", label: "Leading a support team", kind: "must", met: ["[[Led a team of 12 support agents]] across two shifts.", "[[Team lead for chat and phone support]] since 2023."], partly: ["[[Covered for the team lead]] during leave."] },
      { id: "tickets", label: "Ticketing or helpdesk tools", kind: "must", met: ["[[Ran the Zendesk queue]] and set up saved replies.", "[[Managed tickets in Freshdesk]] for 3,000 customers a month."], partly: ["[[Answered customer emails]] from a shared inbox."] },
      { id: "writing", label: "Writing in English and Urdu", kind: "must", met: ["[[Wrote reply templates in English and Urdu]].", "[[Wrote help articles in both languages]] for the app."], partly: ["[[Answered chats in Urdu]]."] },
      { id: "kpi", label: "Tracking support KPIs", kind: "nice", met: ["[[Cut first reply time from 6 hours to 40 minutes]]."], partly: ["[[Reported weekly ticket counts]]."] },
      { id: "training", label: "Training new agents", kind: "nice", met: ["[[Trained 25 new agents]] in their first month."], partly: ["[[Buddied new joiners]] on their first week."] },
      { id: "shop", label: "E-commerce experience", kind: "nice", met: ["[[Supported an online store]] through sale seasons."], partly: ["[[Handled delivery complaints]] for a courier."] },
    ],
  },
  {
    id: "whs-05",
    code: "WHS-05",
    title: "Warehouse Supervisor",
    city: "Karachi",
    status: "closed",
    createdDaysAgo: 80,
    experience: { min: 3, max: 6 },
    description: "Supervise the night shift at our Korangi warehouse.",
    requirements: [
      { id: "stock", label: "Warehouse stock control", kind: "must", met: ["[[Ran stock control for a 40,000 sq ft warehouse]]."], partly: ["[[Did weekly stock counts]]."] },
      { id: "team", label: "Supervising shift staff", kind: "must", met: ["[[Supervised 30 loaders]] on the night shift."], partly: ["[[Led a small packing team]]."] },
      { id: "safety", label: "Health and safety", kind: "must", met: ["[[Ran monthly fire and safety drills]]."], partly: ["[[Completed basic safety training]]."] },
      { id: "forklift", label: "Forklift licence", kind: "nice", met: ["[[Licensed forklift operator]]."], partly: ["[[Forklift training in progress]]."] },
      { id: "excel", label: "Excel stock reports", kind: "nice", met: ["[[Built daily stock reports in Excel]]."], partly: ["[[Entered stock data in Excel]]."] },
      { id: "cold", label: "Cold chain", kind: "nice", met: ["[[Managed frozen goods at -18°C]]."], partly: ["[[Some work in a chilled store]]."] },
    ],
  },
];

// Short codes keep the list below readable: M met, P partly met, X missing.
function r(code: string): Result[] {
  return code.split("").map((c) => (c === "M" ? "met" : c === "P" ? "partly" : "missing"));
}

function person(name: string) {
  return `${name.toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/).join(".")}@example.com`;
}

type Seed = Omit<Application, "email" | "cvCount" | "results"> & { results: string; cvCount?: number };

const seeds: Seed[] = [
  // MERN Stack Developer: React, Node, MongoDB, REST | TypeScript, cloud, Git
  { id: "a01", name: "Hira Baig", currentRole: "Frontend developer at Kohsar Tech", city: "Lahore", jobId: "mern-01", years: 4, results: "MMMMMXM", status: "new", importedDaysAgo: 1 },
  { id: "a02", name: "Usman Qureshi", currentRole: "Full stack developer at Indus Digital", city: "Islamabad", jobId: "mern-01", years: 7, results: "MMMPPMM", status: "new", importedDaysAgo: 2 },
  { id: "a03", name: "Areeba Khalid", currentRole: "React developer at Daastan Media", city: "Karachi", jobId: "mern-01", years: 3, results: "MPMMMXP", status: "shortlisted", importedDaysAgo: 8 },
  { id: "a04", name: "Talha Rehman", currentRole: "Node.js developer at Kohsar Tech", city: "Lahore", jobId: "mern-01", years: 5, results: "PMMPXMM", status: "pending", importedDaysAgo: 20 },
  { id: "a05", name: "Mahnoor Akhtar", currentRole: "Junior developer at Saffron Mart", city: "Lahore", jobId: "mern-01", years: 2, results: "MMPMPXP", status: "pending", importedDaysAgo: 4 },
  { id: "a06", name: "Faraz Haider", currentRole: "Web developer at Rawal Systems", city: "Rawalpindi", jobId: "mern-01", years: 1, results: "MPPMXXM", status: "new", importedDaysAgo: 6, savedEarlier: true },
  { id: "a07", name: "Zainab Rafiq", currentRole: "Backend developer at Tabeer Labs", city: "Lahore", jobId: "mern-01", years: 3, results: "XMMMMXM", status: "new", importedDaysAgo: 9 },
  { id: "a08", name: "Iqra Naveed", currentRole: "Software intern at Multan Soft", city: "Multan", jobId: "mern-01", years: 0, results: "PPXPXXP", status: "rejected", importedDaysAgo: 22 },
  { id: "a09", name: "Danish Mirza", currentRole: "IT support officer at Gulberg Traders", city: "Faisalabad", jobId: "mern-01", years: 0, results: "XPXPXXP", status: "new", importedDaysAgo: 15, scanned: true },

  // HR Officer: hiring, records, law | HR software, payroll, Excel
  { id: "a10", name: "Rabia Saleem", currentRole: "HR assistant at Sahil Foods", city: "Karachi", jobId: "hro-02", years: 2, results: "MPPMPM", status: "new", importedDaysAgo: 0 },
  { id: "a11", name: "Kamran Yousaf", currentRole: "HR officer at Mehran Packaging", city: "Hyderabad", jobId: "hro-02", years: 4, results: "MMMPMP", status: "new", importedDaysAgo: 3 },
  { id: "a12", name: "Waleed Chaudhry", currentRole: "Recruiter at TalentBridge", city: "Lahore", jobId: "hro-02", years: 3, results: "MPMMXM", status: "shortlisted", importedDaysAgo: 11 },
  { id: "a13", name: "Sobia Nadeem", currentRole: "Admin officer at Clifton Clinics", city: "Karachi", jobId: "hro-02", years: 2, results: "PMPMPM", status: "pending", importedDaysAgo: 5 },
  { id: "a14", name: "Asad Butt", currentRole: "HR intern at Port View Shipping", city: "Karachi", jobId: "hro-02", years: 0, results: "PPPXXM", status: "pending", importedDaysAgo: 28 },
  { id: "a15", name: "Nimra Shafiq", currentRole: "Customer service officer at Sea Breeze Mall", city: "Karachi", jobId: "hro-02", years: 0, results: "XPXXXP", status: "new", importedDaysAgo: 13 },

  // Accounts Assistant: ledger, reconciliations, tax | software, audit, degree
  { id: "a16", name: "Laiba Imtiaz", currentRole: "Accounts officer at Margalla Steel", city: "Islamabad", jobId: "acc-03", years: 3, results: "MMMMMP", status: "shortlisted", importedDaysAgo: 18 },
  { id: "a17", name: "Junaid Aslam", currentRole: "Junior accountant at Pothohar Mills", city: "Rawalpindi", jobId: "acc-03", years: 2, results: "MMPMXM", status: "pending", importedDaysAgo: 7 },
  { id: "a18", name: "Omer Farooq Malik", currentRole: "Accounts assistant at Blue Area Motors", city: "Islamabad", jobId: "acc-03", years: 4, results: "MPMPPM", status: "saved", importedDaysAgo: 45 },
  { id: "a19", name: "Mehwish Anjum", currentRole: "Bookkeeper at Faisal Town Pharmacy", city: "Islamabad", jobId: "acc-03", years: 5, results: "MPPMXP", status: "new", importedDaysAgo: 10 },
  { id: "a20", name: "Saad Hashmi", currentRole: "Audit trainee at Qadri and Co", city: "Islamabad", jobId: "acc-03", years: 1, results: "PMPXMM", status: "new", importedDaysAgo: 33 },
  { id: "a21", name: "Noor ul Ain Sheikh", currentRole: "Cashier at Saddar Bakers", city: "Rawalpindi", jobId: "acc-03", years: 0, results: "PXPXXP", status: "rejected", importedDaysAgo: 35 },

  // Customer Support Lead: leading, tickets, writing | KPIs, training, e-commerce
  { id: "a22", name: "Fatima Awan", currentRole: "Support team lead at Bazaar Hub", city: "Lahore", jobId: "csl-04", years: 4, results: "MMMMPM", status: "new", importedDaysAgo: 0 },
  { id: "a23", name: "Hamza Malik", currentRole: "Customer care officer at Ravi Telecom", city: "Gujranwala", jobId: "csl-04", years: 3, results: "PMPPMM", status: "new", importedDaysAgo: 2 },
  { id: "a24", name: "Sara Imran", currentRole: "Support executive at Mall Road Travels", city: "Lahore", jobId: "csl-04", years: 2, results: "PMPMXP", status: "pending", importedDaysAgo: 3 },
  { id: "a25", name: "Bilal Anwar", currentRole: "Call centre agent at Shalimar Connect", city: "Lahore", jobId: "csl-04", years: 2, results: "XMPXPM", status: "new", importedDaysAgo: 1 },

  // Warehouse Supervisor (closed job)
  { id: "a26", name: "Arsalan Khan", currentRole: "Warehouse in-charge at Korangi Cold Store", city: "Karachi", jobId: "whs-05", years: 6, results: "MMMMPM", status: "hired", importedDaysAgo: 60 },
  { id: "a27", name: "Shahid Latif", currentRole: "Store keeper at Lyari Traders", city: "Karachi", jobId: "whs-05", years: 2, results: "PMPXMX", status: "rejected", importedDaysAgo: 58 },
];

export const applications: Application[] = seeds.map((s) => ({
  ...s,
  email: person(s.name),
  results: r(s.results),
  cvCount: s.cvCount ?? 1,
}));

const pdf = (name: string) => ({ name, type: "pdf" as const });
const word = (name: string) => ({ name, type: "word" as const });
const image = (name: string) => ({ name, type: "image" as const });

/** Emails in the connected inbox. Only sender, subject, date and file names. */
export const inboxEmails: InboxEmail[] = [
  // MERN Stack Developer
  { id: "e01", from: { name: "Ali Raza", email: "ali.raza@example.com" }, subject: "Application for MERN Stack Developer (MERN-01)", daysAgo: 0, time: "09:12", attachments: [pdf("Ali_Raza_CV.pdf")], jobId: "mern-01", match: "strong", imported: false, candidate: { currentRole: "Frontend developer at Pixel Bazaar", city: "Lahore", years: 3, results: r("MMPMMXM") } },
  { id: "e02", from: { name: "Maryam Tariq", email: "maryam.tariq@example.com" }, subject: "MERN-01 CV attached", daysAgo: 0, time: "08:47", attachments: [word("Maryam Tariq - Resume.docx")], jobId: "mern-01", match: "strong", imported: false, candidate: { currentRole: "Junior full stack developer at CodeNest", city: "Karachi", years: 1, results: r("MPMPXXM") } },
  { id: "e07", from: { name: "Usman Qureshi", email: "usman.qureshi@example.com" }, subject: "MERN-01 updated CV", daysAgo: 0, time: "07:55", attachments: [pdf("Usman_Qureshi_CV_v2.pdf")], jobId: "mern-01", match: "strong", duplicateOf: "a02", imported: false },
  { id: "e03", from: { name: "Adeel Sarwar", email: "adeel.sarwar@example.com" }, subject: "Applying for MERN Stack Developer", daysAgo: 1, time: "18:30", attachments: [pdf("CV_Adeel_Sarwar.pdf")], jobId: "mern-01", match: "strong", imported: false, candidate: { currentRole: "Software engineer at Cloudwala", city: "Islamabad", years: 5, results: r("MMMMPMM") } },
  { id: "e06", from: { name: "Hira Baig", email: "hira.baig@example.com" }, subject: "MERN Stack Developer application", daysAgo: 1, time: "11:03", attachments: [pdf("Hira_Baig_CV.pdf")], jobId: "mern-01", match: "strong", imported: true },
  { id: "e08", from: { name: "Taimoor Shah", email: "taimoor.shah@example.com" }, subject: "Application: MERN Stack Developer", daysAgo: 2, time: "14:21", attachments: [], jobId: "mern-01", match: "strong", problem: "link", imported: false },
  { id: "e04", from: { name: "Hina Javed", email: "hina.javed@example.com" }, subject: "MERN Stack Developer, CV and portfolio", daysAgo: 3, time: "10:40", attachments: [pdf("Hina Javed CV.pdf"), pdf("Portfolio.pdf")], jobId: "mern-01", match: "strong", imported: false, candidate: { currentRole: "React developer at Bytehouse", city: "Lahore", years: 2, results: r("MPPMMPX") } },
  { id: "e05", from: { name: "Kashif Mehmood", email: "kashif.mehmood@example.com" }, subject: "Re: MERN-01", daysAgo: 12, time: "21:15", attachments: [image("Scan_0012.jpg")], jobId: "mern-01", match: "strong", scanned: true, imported: false, candidate: { currentRole: "Web developer at Gulshan Prints", city: "Karachi", years: 2, results: r("PMMPXXP") } },

  // HR Officer
  { id: "e09", from: { name: "Amna Riaz", email: "amna.riaz@example.com" }, subject: "HR Officer position (HRO-02)", daysAgo: 0, time: "10:05", attachments: [pdf("Amna_Riaz_CV.pdf")], jobId: "hro-02", match: "strong", imported: false, candidate: { currentRole: "HR coordinator at Port Grand Foods", city: "Karachi", years: 2, results: r("MMPPMM") } },
  { id: "e24", from: { name: "Rabia Saleem", email: "rabia.saleem@example.com" }, subject: "HR Officer application", daysAgo: 0, time: "08:15", attachments: [pdf("Rabia_Saleem_CV.pdf")], jobId: "hro-02", match: "strong", imported: true },
  { id: "e23", from: { name: "Bushra Naz", email: "bushra.naz@example.com" }, subject: "Question about the HR Officer job", daysAgo: 1, time: "13:48", attachments: [], jobId: "hro-02", match: "strong", imported: false },
  { id: "e10", from: { name: "Farhan Siddiqi", email: "farhan.siddiqi@example.com" }, subject: "Application for HR Officer", daysAgo: 2, time: "16:32", attachments: [word("Farhan CV.docx")], jobId: "hro-02", match: "strong", imported: false, candidate: { currentRole: "HR executive at Indus Mills", city: "Hyderabad", years: 3, results: r("MPMMPP") } },
  { id: "e11", from: { name: "Zubair Hussain", email: "zubair.hussain@example.com" }, subject: "HRO-02", daysAgo: 19, time: "12:00", attachments: [pdf("CV_protected.pdf")], jobId: "hro-02", match: "strong", problem: "unreadable", imported: false },

  // Accounts Assistant
  { id: "e12", from: { name: "Rimsha Aziz", email: "rimsha.aziz@example.com" }, subject: "Accounts Assistant ACC-03", daysAgo: 4, time: "09:30", attachments: [pdf("Rimsha Aziz CV.pdf")], jobId: "acc-03", match: "strong", imported: false, candidate: { currentRole: "Accounts trainee at Faisal and Co", city: "Islamabad", years: 1, results: r("MMPMPM") } },
  { id: "e26", from: { name: "Junaid Aslam", email: "junaid.aslam@example.com" }, subject: "Accounts Assistant application", daysAgo: 7, time: "17:10", attachments: [pdf("Junaid_Aslam_CV.pdf")], jobId: "acc-03", match: "strong", imported: true },
  { id: "e13", from: { name: "Naveed Akram", email: "naveed.akram@example.com" }, subject: "Application for Accounts Assistant", daysAgo: 40, time: "11:45", attachments: [pdf("Naveed_Akram_Resume.pdf")], jobId: "acc-03", match: "strong", imported: false, candidate: { currentRole: "Assistant accountant at Saddar Motors", city: "Rawalpindi", years: 3, results: r("MPMPMM") } },

  // Customer Support Lead
  { id: "e14", from: { name: "Mehak Fatima", email: "mehak.fatima@example.com" }, subject: "Customer Support Lead (CSL-04)", daysAgo: 0, time: "11:20", attachments: [pdf("Mehak_Fatima_CV.pdf")], jobId: "csl-04", match: "strong", imported: false, candidate: { currentRole: "Senior support agent at QuickCart", city: "Lahore", years: 4, results: r("PMMMMM") } },
  { id: "e25", from: { name: "Fatima Awan", email: "fatima.awan@example.com" }, subject: "CSL-04 application", daysAgo: 0, time: "07:30", attachments: [pdf("Fatima_Awan_CV.pdf")], jobId: "csl-04", match: "strong", imported: true },
  { id: "e15", from: { name: "Owais Qadir", email: "owais.qadir@example.com" }, subject: "Application, Customer Support Lead", daysAgo: 1, time: "16:02", attachments: [pdf("Owais_CV.pdf"), word("Cover_letter.docx")], jobId: "csl-04", match: "strong", imported: false, candidate: { currentRole: "Support supervisor at TeleHub", city: "Lahore", years: 5, results: r("MMPMPX") } },
  { id: "e16", from: { name: "Nadia Hameed", email: "nadia.hameed@example.com" }, subject: "CSL-04 application", daysAgo: 6, time: "19:25", attachments: [image("Nadia-Hameed-CV.jpg")], jobId: "csl-04", match: "strong", scanned: true, imported: false, candidate: { currentRole: "Call centre team lead at RingPak", city: "Gujranwala", years: 3, results: r("MPMPMP") } },

  // Vague emails: a possible match for any job
  { id: "e17", from: { name: "Imran Shaukat", email: "imran.shaukat@example.com" }, subject: "Please find my CV", daysAgo: 0, time: "06:40", attachments: [pdf("CV.pdf")], jobId: null, match: "possible", imported: false, candidate: { currentRole: "Operations officer at Lahore Dry Port", city: "Lahore", years: 3 } },
  { id: "e18", from: { name: "Saba Karim", email: "saba.karim@example.com" }, subject: "Job application", daysAgo: 2, time: "12:12", attachments: [word("Saba Karim Resume.docx")], jobId: null, match: "possible", imported: false, candidate: { currentRole: "Team coordinator at Clifton Clinics", city: "Karachi", years: 2 } },
  { id: "e21", from: { name: "Saddar Stationers", email: "accounts@example.com" }, subject: "Documents attached", daysAgo: 1, time: "15:00", attachments: [pdf("Invoice_2291.pdf")], jobId: null, match: "possible", problem: "not-cv", imported: false },
  { id: "e19", from: { name: "Usama Bashir", email: "usama.bashir@example.com" }, subject: "CV for any suitable position", daysAgo: 9, time: "20:05", attachments: [pdf("Usama_Bashir.pdf")], jobId: null, match: "possible", imported: false, candidate: { currentRole: "Graduate trainee at Pothohar Mills", city: "Rawalpindi", years: 1 } },
  { id: "e20", from: { name: "Komal Rasheed", email: "komal.rasheed@example.com" }, subject: "Looking for opportunities", daysAgo: 27, time: "09:55", attachments: [pdf("Komal_CV.pdf")], jobId: null, match: "possible", imported: false, candidate: { currentRole: "Customer service officer at Ravi Telecom", city: "Lahore", years: 4 } },

  // A CV for a job we don't have: filtered out when a job is chosen
  { id: "e22", from: { name: "Areej Malik", email: "areej.malik@example.com" }, subject: "Application for Graphic Designer", daysAgo: 5, time: "10:10", attachments: [pdf("Areej_Portfolio.pdf")], jobId: null, match: null, imported: false },
];

// ---------------------------------------------------------------------------
// All CVs: what the AI reads from each CV, beyond the job requirements.

export type EducationLevel = "school" | "bachelor" | "master" | "professional";

export const educationLabels: Record<EducationLevel, string> = {
  school: "Matric or intermediate",
  bachelor: "Bachelor’s degree",
  master: "Master’s degree",
  professional: "Professional, such as ACCA",
};

export type CvFile = { name: string; type: FileType; source: "email" | "upload" };

/** Details read from a person's CV. Kept per person, not per job. */
export type Profile = {
  education: string;
  level: EducationLevel | null;
  skills: string[];
  file: CvFile;
};

const fromEmail = (name: string, type: FileType = "pdf"): CvFile => ({ name, type, source: "email" });
const uploaded = (name: string, type: FileType = "pdf"): CvFile => ({ name, type, source: "upload" });

/** Keyed by email address, because one person can apply for several jobs. */
export const profiles: Record<string, Profile> = {
  "hira.baig@example.com": { education: "BS Computer Science, University of the Punjab, 2021", level: "bachelor", skills: ["React", "Node.js", "MongoDB", "TypeScript", "Git"], file: fromEmail("Hira_Baig_CV.pdf") },
  "usman.qureshi@example.com": { education: "BS Software Engineering, NUST, 2019", level: "bachelor", skills: ["Node.js", "React", "MongoDB", "AWS", "Docker", "Git"], file: fromEmail("Usman_Qureshi_CV.pdf") },
  "areeba.khalid@example.com": { education: "BS Computer Science, University of Karachi, 2022", level: "bachelor", skills: ["React", "MongoDB", "REST APIs", "TypeScript", "Figma"], file: fromEmail("Areeba Khalid - CV.docx", "word") },
  "talha.rehman@example.com": { education: "BS Information Technology, UET Lahore, 2020", level: "bachelor", skills: ["Node.js", "Express", "MongoDB", "AWS", "Git"], file: fromEmail("Talha_Rehman_CV.pdf") },
  "mahnoor.akhtar@example.com": { education: "BS Computer Science, Lahore College for Women University, 2023", level: "bachelor", skills: ["React", "Node.js", "REST APIs", "JavaScript"], file: fromEmail("Mahnoor_Akhtar_CV.pdf") },
  "faraz.haider@example.com": { education: "BS Computer Science, Arid Agriculture University, 2024", level: "bachelor", skills: ["React", "REST APIs", "Git", "HTML and CSS"], file: fromEmail("Faraz_Haider_CV.pdf") },
  "zainab.rafiq@example.com": { education: "MS Computer Science, LUMS, 2022", level: "master", skills: ["Node.js", "MongoDB", "REST APIs", "TypeScript", "Git"], file: fromEmail("Zainab Rafiq Resume.pdf") },
  "iqra.naveed@example.com": { education: "BS Computer Science, Bahauddin Zakariya University, in progress", level: "school", skills: ["JavaScript", "HTML and CSS", "Git"], file: fromEmail("Iqra_Naveed_CV.pdf") },
  "danish.mirza@example.com": { education: "Intermediate in Computer Science, Faisalabad, 2020", level: "school", skills: ["Computer support", "Networking", "Excel"], file: fromEmail("Danish_Mirza_scan.jpg", "image") },
  "rabia.saleem@example.com": { education: "BBA, University of Karachi, 2023", level: "bachelor", skills: ["Recruitment", "HR software", "Excel", "Onboarding"], file: fromEmail("Rabia_Saleem_CV.pdf") },
  "kamran.yousaf@example.com": { education: "MBA in Human Resources, University of Sindh, 2020", level: "master", skills: ["Recruitment", "Employee records", "Labour law", "Payroll"], file: fromEmail("Kamran_Yousaf_CV.pdf") },
  "waleed.chaudhry@example.com": { education: "BBA, University of the Punjab, 2021", level: "bachelor", skills: ["Recruitment", "Interviewing", "Labour law", "Excel"], file: fromEmail("Waleed Chaudhry CV.docx", "word") },
  "sobia.nadeem@example.com": { education: "BCom, University of Karachi, 2022", level: "bachelor", skills: ["Employee records", "Office admin", "HR software", "Excel"], file: fromEmail("Sobia_Nadeem_CV.pdf") },
  "asad.butt@example.com": { education: "BBA, Karachi, in progress", level: "school", skills: ["Recruitment support", "Excel"], file: fromEmail("Asad_Butt_CV.pdf") },
  "nimra.shafiq@example.com": { education: "BA, University of Karachi, 2023", level: "bachelor", skills: ["Customer service", "Excel"], file: fromEmail("Nimra_Shafiq_CV.pdf") },
  "laiba.imtiaz@example.com": { education: "BCom (Hons), Islamabad, 2021", level: "bachelor", skills: ["Bookkeeping", "Bank reconciliations", "Sales tax", "QuickBooks", "Audit support"], file: fromEmail("Laiba_Imtiaz_CV.pdf") },
  "junaid.aslam@example.com": { education: "BCom, Gordon College Rawalpindi, 2022", level: "bachelor", skills: ["Bookkeeping", "Bank reconciliations", "QuickBooks"], file: fromEmail("Junaid_Aslam_CV.pdf") },
  "omer.farooq.malik@example.com": { education: "ACCA, 9 papers passed", level: "professional", skills: ["Bookkeeping", "Sales tax", "SAP Business One", "Audit support"], file: uploaded("Omer Farooq Malik CV.pdf") },
  "mehwish.anjum@example.com": { education: "BCom, Allama Iqbal Open University, 2019", level: "bachelor", skills: ["Bookkeeping", "Bank reconciliations", "Tally"], file: fromEmail("Mehwish_Anjum_CV.docx", "word") },
  "saad.hashmi@example.com": { education: "BCom, 2023. ACCA in progress", level: "bachelor", skills: ["Audit support", "Bank reconciliations", "Excel"], file: fromEmail("Saad_Hashmi_CV.pdf") },
  "noor.ul.ain.sheikh@example.com": { education: "Intermediate in Commerce, Rawalpindi, 2022", level: "school", skills: ["Cash handling", "Excel"], file: fromEmail("Noor_ul_Ain_CV.pdf") },
  "fatima.awan@example.com": { education: "BS Mass Communication, Kinnaird College, 2020", level: "bachelor", skills: ["Team leadership", "Zendesk", "English and Urdu writing", "Support KPIs", "Training"], file: fromEmail("Fatima_Awan_CV.pdf") },
  "hamza.malik@example.com": { education: "BA, University of the Punjab, 2021", level: "bachelor", skills: ["Freshdesk", "Customer care", "Training"], file: fromEmail("Hamza_Malik_CV.pdf") },
  "sara.imran@example.com": { education: "BBA, Lahore, 2023", level: "bachelor", skills: ["Ticketing", "Customer care", "English and Urdu writing"], file: fromEmail("Sara_Imran_CV.pdf") },
  "bilal.anwar@example.com": { education: "Intermediate, Lahore, 2021", level: "school", skills: ["Phone support", "Freshdesk"], file: fromEmail("Bilal_Anwar_CV.pdf") },
  "arsalan.khan@example.com": { education: "BCom, University of Karachi, 2016", level: "bachelor", skills: ["Stock control", "Team supervision", "Health and safety", "Forklift licence", "Cold chain"], file: uploaded("Arsalan_Khan_CV.pdf") },
  "shahid.latif@example.com": { education: "Matric, Karachi, 2017", level: "school", skills: ["Stock keeping", "Excel"], file: fromEmail("Shahid_Latif_CV.pdf") },
  "sana.ahmed@example.com": { education: "BBA, University of the Punjab, 2021", level: "bachelor", skills: ["Sales reports", "Excel", "Customer follow-up", "English and Urdu writing"], file: uploaded("Sana_Ahmed_Resume.docx", "word") },
  "yasir.iqbal@example.com": { education: "BBA in Supply Chain, Karachi, 2019", level: "bachelor", skills: ["Stock control", "Excel stock reports", "Team supervision", "Cold chain"], file: uploaded("Yasir Iqbal CV.pdf") },
};

/** A CV kept in All CVs without being added to any job yet. */
export type LibraryCv = Pick<
  Application,
  "id" | "name" | "email" | "currentRole" | "city" | "years" | "importedDaysAgo" | "scanned" | "cvCount"
>;

export const library: LibraryCv[] = [
  { id: "l01", name: "Sana Ahmed", email: "sana.ahmed@example.com", currentRole: "Sales coordinator at Gulberg Traders", city: "Lahore", years: 3, importedDaysAgo: 12, cvCount: 1 },
  { id: "l02", name: "Yasir Iqbal", email: "yasir.iqbal@example.com", currentRole: "Logistics coordinator at Port Qasim Movers", city: "Karachi", years: 5, importedDaysAgo: 26, cvCount: 1 },
];

// ---------------------------------------------------------------------------
// Emails to candidates.

export type TemplateKind = "shortlisted" | "rejected" | "saved" | "other";

export type EmailTemplate = {
  id: string;
  name: string;
  kind: TemplateKind;
  subject: string;
  body: string;
  /** The three that come with every workspace. They can be edited, not deleted. */
  builtIn: boolean;
  editedDaysAgo: number;
};

export const emailTemplates: EmailTemplate[] = [
  {
    id: "t-shortlisted",
    name: "Invite to interview",
    kind: "shortlisted",
    builtIn: true,
    editedDaysAgo: 20,
    subject: "Interview for {job_title} at {company}",
    body: "Dear {first_name},\n\nThank you for applying for the {job_title} role at {company}. We enjoyed reading your CV and would like to invite you to an interview.\n\nPlease reply to this email with two or three times that suit you next week, and we will confirm one.\n\nKind regards,\n{your_name}\n{company}",
  },
  {
    id: "t-rejected",
    name: "Not going ahead",
    kind: "rejected",
    builtIn: true,
    editedDaysAgo: 20,
    subject: "Your application for {job_title}",
    body: "Dear {first_name},\n\nThank you for your interest in the {job_title} role at {company}, and for the time you took to apply.\n\nAfter reviewing all applications, we have decided not to take your application further for this role. This was a difficult decision, as we received many strong CVs.\n\nWe wish you every success in your search.\n\nKind regards,\n{your_name}\n{company}",
  },
  {
    id: "t-saved",
    name: "Saved for a future role",
    kind: "saved",
    builtIn: true,
    editedDaysAgo: 20,
    subject: "Keeping your CV on file at {company}",
    body: "Dear {first_name},\n\nThank you for applying for the {job_title} role. We are not moving ahead with your application for this position, but we were impressed by your experience and would like to keep your CV on file.\n\nWe will contact you if a suitable role opens up. If you would rather we did not keep your details, reply to this email and we will delete them.\n\nKind regards,\n{your_name}\n{company}",
  },
  {
    id: "t-documents",
    name: "Documents before joining",
    kind: "other",
    builtIn: false,
    editedDaysAgo: 61,
    subject: "Documents needed before you join {company}",
    body: "Dear {first_name},\n\nCongratulations again on your offer for the {job_title} role. Before your first day, please send us:\n\n- A copy of your CNIC\n- Your last degree or certificate\n- Two passport-size photos\n\nYou can reply to this email with scans or photos.\n\nKind regards,\n{your_name}\n{company}",
  },
];

export type SentStatus = "sending" | "sent" | "failed";
export type EmailSource = "template" | "ai" | "own";

export type SentEmail = {
  id: string;
  applicationId: string;
  to: { name: string; email: string };
  jobId: string;
  templateId: string | null;
  source: EmailSource;
  subject: string;
  body: string;
  daysAgo: number;
  time: string;
  status: SentStatus;
};

/** Emails sent before "today". Template text is filled in by the store. */
export const sentEmailSeeds: (Pick<SentEmail, "id" | "applicationId" | "templateId" | "source" | "daysAgo" | "time" | "status"> & {
  subject?: string;
  body?: string;
})[] = [
  { id: "s01", applicationId: "a03", templateId: "t-shortlisted", source: "template", daysAgo: 7, time: "10:14", status: "sent" },
  { id: "s02", applicationId: "a12", templateId: "t-shortlisted", source: "template", daysAgo: 10, time: "15:40", status: "sent" },
  { id: "s03", applicationId: "a16", templateId: "t-shortlisted", source: "template", daysAgo: 17, time: "09:05", status: "sent" },
  {
    id: "s04",
    applicationId: "a04",
    templateId: null,
    source: "ai",
    daysAgo: 19,
    time: "12:30",
    status: "sent",
    subject: "{job_title}: a question about your Node.js work",
    body: "Dear {first_name},\n\nThank you for applying for the {job_title} role at {company}. Before we decide on next steps, could you share a link to a Node.js project you are proud of, and tell us your notice period?\n\nA short reply to this email is all we need.\n\nKind regards,\n{your_name}\n{company}",
  },
  { id: "s05", applicationId: "a08", templateId: "t-rejected", source: "template", daysAgo: 21, time: "17:02", status: "sent" },
  { id: "s06", applicationId: "a21", templateId: "t-rejected", source: "template", daysAgo: 34, time: "11:48", status: "failed" },
  { id: "s07", applicationId: "a18", templateId: "t-saved", source: "template", daysAgo: 44, time: "14:15", status: "sent" },
  { id: "s08", applicationId: "a27", templateId: "t-rejected", source: "template", daysAgo: 57, time: "10:00", status: "sent" },
  { id: "s09", applicationId: "a26", templateId: "t-documents", source: "template", daysAgo: 59, time: "16:20", status: "sent" },
];

/** Bulk emails go out slowly, with a limit per day. */
export const DAILY_EMAIL_LIMIT = 200;

/** The workspace's own AI key. Only how it starts and its last 4 characters are kept here. */
export type AiSetting = {
  provider: AiProviderId;
  keyStart: string;
  keyEnd: string;
  addedDaysAgo: number;
  /** When it was saved. Only for a real key. */
  addedAt?: string;
  /** Why CVs are waiting right now, if that's because of the key or the company. */
  hold?: HoldReason | null;
  /** The same for scoring people. */
  scoreHold?: HoldReason | null;
};

export type Settings = {
  /** Unused candidates are deleted after this many months. */
  retentionMonths: number;
  twoStep: boolean;
  /** Lets HR move emails to the company inbox's Trash, not only remove them from HireSorted. */
  mailboxDelete: boolean;
  ai: AiSetting | null;
};

export const defaultSettings: Settings = {
  retentionMonths: 12,
  twoStep: false,
  mailboxDelete: false,
  ai: { provider: "anthropic", keyStart: "sk-ant-", keyEnd: "x7Qa", addedDaysAgo: 34 },
};
