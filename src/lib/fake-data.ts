// Fake data for the design step. Every person, company and email here is
// invented. This file goes away once the screens read from the database.

export type JobStatus = "open" | "closed";

export type Job = {
  id: string;
  code: string;
  title: string;
  city: string;
  status: JobStatus;
};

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
  currentRole: string;
  city: string;
  jobId: string;
  score: number;
  missingMustHave?: boolean;
  status: CandidateStatus;
  /** Days before "today" that the CV was imported. 0 means today. */
  importedDaysAgo: number;
};

export type InboxEmail = {
  id: string;
  /** The job the email seems to be for, or null when it is unclear. */
  jobId: string | null;
  daysAgo: number;
  imported: boolean;
};

/** Fake data uses a fixed "today", so the dates always look the same. */
export const TODAY = new Date(Date.UTC(2026, 11, 30));

export const currentUser = {
  name: "Ayesha Siddiqui",
  initials: "AS",
  email: "ayesha@chenablogistics.pk",
};

export const workspace = {
  name: "Chenab Logistics",
};

export const jobs: Job[] = [
  { id: "mern-01", code: "MERN-01", title: "MERN Stack Developer", city: "Lahore", status: "open" },
  { id: "hro-02", code: "HRO-02", title: "HR Officer", city: "Karachi", status: "open" },
  { id: "acc-03", code: "ACC-03", title: "Accounts Assistant", city: "Islamabad", status: "open" },
  { id: "csl-04", code: "CSL-04", title: "Customer Support Lead", city: "Lahore", status: "open" },
  { id: "whs-05", code: "WHS-05", title: "Warehouse Supervisor", city: "Karachi", status: "closed" },
];

export const applications: Application[] = [
  // MERN Stack Developer
  { id: "a01", name: "Hira Baig", currentRole: "Frontend developer at Kohsar Tech", city: "Lahore", jobId: "mern-01", score: 92, status: "new", importedDaysAgo: 1 },
  { id: "a02", name: "Usman Qureshi", currentRole: "Full stack developer at Indus Digital", city: "Islamabad", jobId: "mern-01", score: 85, status: "new", importedDaysAgo: 2 },
  { id: "a03", name: "Areeba Khalid", currentRole: "React developer at Daastan Media", city: "Karachi", jobId: "mern-01", score: 81, status: "shortlisted", importedDaysAgo: 8 },
  { id: "a04", name: "Talha Rehman", currentRole: "Node.js developer at Kohsar Tech", city: "Lahore", jobId: "mern-01", score: 77, status: "pending", importedDaysAgo: 20 },
  { id: "a05", name: "Mahnoor Akhtar", currentRole: "Junior developer at Saffron Mart", city: "Lahore", jobId: "mern-01", score: 74, status: "pending", importedDaysAgo: 4 },
  { id: "a06", name: "Faraz Haider", currentRole: "Web developer at Rawal Systems", city: "Rawalpindi", jobId: "mern-01", score: 63, status: "new", importedDaysAgo: 6 },
  { id: "a07", name: "Zainab Rafiq", currentRole: "Backend developer at Tabeer Labs", city: "Lahore", jobId: "mern-01", score: 52, missingMustHave: true, status: "new", importedDaysAgo: 9 },
  { id: "a08", name: "Iqra Naveed", currentRole: "Software intern at Multan Soft", city: "Multan", jobId: "mern-01", score: 45, status: "rejected", importedDaysAgo: 22 },
  { id: "a09", name: "Danish Mirza", currentRole: "IT support officer at Gulberg Traders", city: "Faisalabad", jobId: "mern-01", score: 31, status: "new", importedDaysAgo: 15 },

  // HR Officer
  { id: "a10", name: "Rabia Saleem", currentRole: "HR assistant at Sahil Foods", city: "Karachi", jobId: "hro-02", score: 88, status: "new", importedDaysAgo: 0 },
  { id: "a11", name: "Kamran Yousaf", currentRole: "HR officer at Mehran Packaging", city: "Hyderabad", jobId: "hro-02", score: 79, status: "new", importedDaysAgo: 3 },
  { id: "a12", name: "Waleed Chaudhry", currentRole: "Recruiter at TalentBridge", city: "Lahore", jobId: "hro-02", score: 71, status: "shortlisted", importedDaysAgo: 11 },
  { id: "a13", name: "Sobia Nadeem", currentRole: "Admin officer at Clifton Clinics", city: "Karachi", jobId: "hro-02", score: 66, status: "pending", importedDaysAgo: 5 },
  { id: "a14", name: "Asad Butt", currentRole: "HR intern at Port View Shipping", city: "Karachi", jobId: "hro-02", score: 57, status: "pending", importedDaysAgo: 28 },
  { id: "a15", name: "Nimra Shafiq", currentRole: "Customer service officer at Sea Breeze Mall", city: "Karachi", jobId: "hro-02", score: 38, status: "new", importedDaysAgo: 13 },

  // Accounts Assistant
  { id: "a16", name: "Laiba Imtiaz", currentRole: "Accounts officer at Margalla Steel", city: "Islamabad", jobId: "acc-03", score: 90, status: "shortlisted", importedDaysAgo: 18 },
  { id: "a17", name: "Junaid Aslam", currentRole: "Junior accountant at Pothohar Mills", city: "Rawalpindi", jobId: "acc-03", score: 82, status: "pending", importedDaysAgo: 7 },
  { id: "a18", name: "Omer Farooq Malik", currentRole: "Accounts assistant at Blue Area Motors", city: "Islamabad", jobId: "acc-03", score: 76, status: "saved", importedDaysAgo: 45 },
  { id: "a19", name: "Mehwish Anjum", currentRole: "Bookkeeper at Faisal Town Pharmacy", city: "Islamabad", jobId: "acc-03", score: 69, status: "new", importedDaysAgo: 10 },
  { id: "a20", name: "Saad Hashmi", currentRole: "Audit trainee at Qadri and Co", city: "Islamabad", jobId: "acc-03", score: 61, status: "new", importedDaysAgo: 33 },
  { id: "a21", name: "Noor ul Ain Sheikh", currentRole: "Cashier at Saddar Bakers", city: "Rawalpindi", jobId: "acc-03", score: 42, status: "rejected", importedDaysAgo: 35 },

  // Customer Support Lead
  { id: "a22", name: "Fatima Awan", currentRole: "Support team lead at Bazaar Hub", city: "Lahore", jobId: "csl-04", score: 86, status: "new", importedDaysAgo: 0 },
  { id: "a23", name: "Hamza Malik", currentRole: "Customer care officer at Ravi Telecom", city: "Gujranwala", jobId: "csl-04", score: 72, status: "new", importedDaysAgo: 2 },
  { id: "a24", name: "Sara Imran", currentRole: "Support executive at Mall Road Travels", city: "Lahore", jobId: "csl-04", score: 64, status: "pending", importedDaysAgo: 3 },
  { id: "a25", name: "Bilal Anwar", currentRole: "Call centre agent at Shalimar Connect", city: "Lahore", jobId: "csl-04", score: 58, status: "new", importedDaysAgo: 1 },

  // Warehouse Supervisor (closed job)
  { id: "a26", name: "Arsalan Khan", currentRole: "Warehouse in-charge at Korangi Cold Store", city: "Karachi", jobId: "whs-05", score: 84, status: "hired", importedDaysAgo: 60 },
  { id: "a27", name: "Shahid Latif", currentRole: "Store keeper at Lyari Traders", city: "Karachi", jobId: "whs-05", score: 55, status: "rejected", importedDaysAgo: 58 },
];

/** Emails in the connected inbox that have a CV attached. */
export const inboxEmails: InboxEmail[] = [
  { id: "e01", jobId: "mern-01", daysAgo: 0, imported: false },
  { id: "e02", jobId: "mern-01", daysAgo: 0, imported: false },
  { id: "e03", jobId: "mern-01", daysAgo: 1, imported: false },
  { id: "e04", jobId: "mern-01", daysAgo: 3, imported: false },
  { id: "e05", jobId: "mern-01", daysAgo: 12, imported: false },
  { id: "e06", jobId: "mern-01", daysAgo: 1, imported: true },
  { id: "e07", jobId: "hro-02", daysAgo: 0, imported: false },
  { id: "e08", jobId: "hro-02", daysAgo: 2, imported: false },
  { id: "e09", jobId: "hro-02", daysAgo: 19, imported: false },
  { id: "e10", jobId: "acc-03", daysAgo: 4, imported: false },
  { id: "e11", jobId: "acc-03", daysAgo: 40, imported: false },
  { id: "e12", jobId: "csl-04", daysAgo: 0, imported: false },
  { id: "e13", jobId: "csl-04", daysAgo: 1, imported: false },
  { id: "e14", jobId: "csl-04", daysAgo: 6, imported: false },
  { id: "e15", jobId: null, daysAgo: 0, imported: false },
  { id: "e16", jobId: null, daysAgo: 2, imported: false },
  { id: "e17", jobId: null, daysAgo: 9, imported: false },
  { id: "e18", jobId: null, daysAgo: 27, imported: false },
];
