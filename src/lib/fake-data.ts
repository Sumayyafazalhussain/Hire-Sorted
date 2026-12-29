// Fake data for the design step. Every person, company and email here is
// invented. Email addresses use example.com, which can never reach a real
// person. This file goes away once the screens read from the database.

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
  createdDaysAgo: number;
  experience: { min: number; max: number };
  description: string;
  requirements: Requirement[];
};

export type Result = "met" | "partly" | "missing";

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
  inbox: { mode: "connected" as "connected" | "manual", email: "careers@example.com" },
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
