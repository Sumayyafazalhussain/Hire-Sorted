// Choices for the company details, used when setting up the workspace and
// again in Settings.

export const industries = [
  "Logistics and transport",
  "Software and IT",
  "Retail and e-commerce",
  "Manufacturing",
  "Textiles",
  "Healthcare",
  "Education",
  "Banking and finance",
  "Food and hospitality",
  "Other",
];

export const sizes = ["1–10", "11–50", "51–200", "201–500", "More than 500"];

export const countries = ["Pakistan", "United Arab Emirates", "Saudi Arabia", "Qatar", "United Kingdom", "Other"];

export type CompanyDetails = { name: string; industry: string; size: string; country: string };
export type CompanyErrors = Partial<Record<keyof CompanyDetails, string>>;

/**
 * Checks company details sent to the server, which can't trust the page.
 * Gives back the tidied details, or what's wrong with them.
 */
export function checkCompany(input: unknown): { details: CompanyDetails; errors?: CompanyErrors } {
  const value = (key: keyof CompanyDetails) => {
    const v = (input as Record<string, unknown> | null)?.[key];
    return typeof v === "string" ? v.trim() : "";
  };
  const details = { name: value("name"), industry: value("industry"), size: value("size"), country: value("country") };
  const errors: CompanyErrors = {
    name: !details.name
      ? "Enter your company name."
      : details.name.length > 100
        ? "Use 100 characters or fewer."
        : undefined,
    industry: industries.includes(details.industry) ? undefined : "Choose an industry.",
    size: sizes.includes(details.size) ? undefined : "Choose how many people work at the company.",
    country: countries.includes(details.country) ? undefined : "Choose a country.",
  };
  const wrong = Object.values(errors).some(Boolean);
  return wrong ? { details, errors } : { details };
}
