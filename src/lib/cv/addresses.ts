// Whose email address is it? Decides when an address can't be the
// candidate's: a job board, a robot, or the company itself.

const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase();
const isAt = (domain: string, list: readonly string[]) => list.some((d) => domain === d || domain.endsWith(`.${d}`));

const NO_REPLY =
  /^(?:no[._-]?reply|do[._-]?not[._-]?reply|not?[._-]?reply|noreply\w*|notifications?|notify|mailer(?:-daemon)?|mail-daemon|postmaster|bounces?|alerts?|automated|auto-?reply|system|webmaster)(?:[+._-].*)?$|(?:^|[._-])no-?reply$/i;

const JOB_BOARDS = [
  "rozee.pk", "mustakbil.com", "brightspyre.com", "jobz.pk", "jobee.pk", "paperpk.com", "bayt.com", "gulftalent.com", "naukri.com",
  "naukrigulf.com", "indeed.com", "indeedemail.com", "linkedin.com", "glassdoor.com", "monster.com", "ziprecruiter.com", "careerbuilder.com",
  "careerjet.com", "simplyhired.com", "dice.com", "stepstone.de", "stepstone.com", "totaljobs.com", "reed.co.uk", "cv-library.co.uk", "seek.com.au", "jobstreet.com",
  "upwork.com", "fiverr.com", "freelancer.com", "wellfound.com", "angel.co", "workable.com", "workablemail.com", "greenhouse.io",
  "greenhouse-mail.io", "lever.co", "smartrecruiters.com", "bamboohr.com", "jobvite.com", "recruitee.com", "breezy.hr", "breezy-mail.com",
  "teamtailor.com", "teamtailor-mail.com", "ashbyhq.com", "zohorecruit.com", "typeform.com", "jotform.com",
] as const;

/** Services where anyone can have an address, so the part after the @ says nothing about a company. */
const PUBLIC_EMAIL =
  /^(?:gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|rocketmail|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|zoho|zohomail|yandex|tutanota|tuta|fastmail|hushmail|inbox|rediffmail)\.(?:com?|net|org|me|io|in|ru|de|fr|it|es|pk|ae|eu|fm|(?:com?|net)\.[a-z]{2})$/;

export const isPublicEmail = (address: string) => PUBLIC_EMAIL.test(domainOf(address));

/** A robot or a job board: never the candidate's own address. */
export const isRobotOrJobBoard = (address: string) =>
  NO_REPLY.test(address.slice(0, Math.max(0, address.lastIndexOf("@")))) || isAt(domainOf(address), JOB_BOARDS);

export type OurAddresses = { inbox: string | null; members: string[] };

/**
 * The company's own address. With an inbox at Gmail, Outlook and the like,
 * that's only the inbox itself and the addresses the team logs in with:
 * applicants use Gmail too. With the company's own domain, it's everyone there.
 */
export function isOurs(address: string, ours: OurAddresses): boolean {
  const it = address.trim().toLowerCase();
  if ([ours.inbox, ...ours.members].some((own) => own?.trim().toLowerCase() === it)) return true;
  if (!ours.inbox || isPublicEmail(ours.inbox)) return false;
  return isAt(domainOf(it), [domainOf(ours.inbox)]);
}
