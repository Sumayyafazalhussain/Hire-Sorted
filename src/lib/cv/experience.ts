// Counts years of experience from the dates of the jobs in a CV. The AI only
// copies the dates. Counting is done here, the same way for everyone.
//
//   * Two jobs at the same time count once.
//   * A job that goes on counts up to today.
//   * "2019 to 2021" has no months, so each year stands for its middle: that
//     makes 2 years. Starting and ending in one year counts as half a year.
//   * A job without a start, or that ended without saying when, isn't counted.

/** A date is "2023-11", or "2023" when the CV gives no month. */
export type Job = { title: string; company: string | null; start: string | null; end: string | null; current: boolean };

const MIDDLE = 6; // July, when counting from 0.

const yearOf = (date: string) => Number(date.slice(0, 4));
const monthOf = (date: string) => (date.length > 4 ? Number(date.slice(5, 7)) - 1 : null);
const nowAs = (today: Date) => today.getUTCFullYear() * 12 + today.getUTCMonth();

/** From the first month to the month after the last one, in months since the year 0. Null when it can't be counted. */
function span(job: Job, today: Date): [number, number] | null {
  if (!job.start || (!job.end && !job.current)) return null;
  const now = nowAs(today);
  const startYear = yearOf(job.start);
  const startMonth = monthOf(job.start);
  let start = startYear * 12 + (startMonth ?? MIDDLE);
  let end: number;
  if (job.current) {
    end = now;
    // It started this year, and it isn't July yet.
    if (startMonth === null && start >= end) start = startYear * 12;
  } else {
    const endYear = yearOf(job.end!);
    const endMonth = monthOf(job.end!);
    // The last month counts too: January to March is 3 months.
    end = endYear * 12 + (endMonth === null ? MIDDLE : endMonth + 1);
    if (startMonth === null && endMonth === null && startYear === endYear) return [startYear * 12, startYear * 12 + 6];
    if (startMonth === null && start >= end) start = startYear * 12;
    if (endMonth === null && end <= start) end = Math.min((endYear + 1) * 12, start + 1);
    end = Math.min(end, now + 1);
  }
  return end > start ? [start, end] : start <= now ? [start, start] : null;
}

export type Experience = {
  /** Null when the CV has jobs but none of them can be counted. 0 without any job. */
  months: number | null;
  /** Jobs that couldn't be counted. */
  notCounted: number;
};

export function countExperience(jobs: Job[], today: Date): Experience {
  const spans = jobs.map((job) => span(job, today));
  const counted = spans.filter((s) => s !== null).sort((a, b) => a[0] - b[0]);
  const notCounted = spans.length - counted.length;
  if (jobs.length > 0 && counted.length === 0) return { months: null, notCounted };
  let months = 0;
  let until = -Infinity;
  for (const [start, end] of counted) {
    months += Math.max(0, end - Math.max(start, until));
    until = Math.max(until, end);
  }
  return { months, notCounted };
}

/** With one decimal, as it's stored. */
export const asYears = (months: number | null) => (months === null ? null : Math.min(60, Math.round((months / 12) * 10) / 10));

/** "1 year 2 months" */
export function experienceText(months: number): string {
  if (months === 0) return "No work experience";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years} ${years === 1 ? "year" : "years"}` : "", rest ? `${rest} ${rest === 1 ? "month" : "months"}` : ""].filter(Boolean).join(" ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateText = (date: string) => (date.length > 4 ? `${MONTHS[monthOf(date)!]} ${yearOf(date)}` : date);

/** "Nov 2025 to now", or null when the CV gives no dates. */
export function periodText({ start, end, current }: Job): string | null {
  if (start && (end || current)) return start === end ? dateText(start) : `${dateText(start)} to ${end ? dateText(end) : "now"}`;
  if (start) return `From ${dateText(start)}`;
  if (end) return `Until ${dateText(end)}`;
  return current ? "Now" : null;
}

/** "Accountant at Gulberg Traders" */
export const jobText = ({ title, company }: Pick<Job, "title" | "company">) => (title && company ? `${title} at ${company}` : title || (company ?? ""));
