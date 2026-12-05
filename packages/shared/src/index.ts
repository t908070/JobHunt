/** Markets we serve. Mainland China is deferred on purpose (see docs/architecture.md). */
export const COUNTRIES = ["US", "TW"] as const;
export type Country = (typeof COUNTRIES)[number];

export const LOCALES = ["zh-TW", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "zh-TW";

export const CURRENCIES = ["USD", "TWD"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Taiwan postings usually quote monthly pay; US postings usually quote yearly or hourly. */
export const SALARY_PERIODS = ["year", "month", "hour"] as const;
export type SalaryPeriod = (typeof SALARY_PERIODS)[number];

export const REMOTE_TYPES = ["onsite", "hybrid", "remote"] as const;
export type RemoteType = (typeof REMOTE_TYPES)[number];

/**
 * What kind of company posts the job. Staffing and training-placement companies
 * are hidden from search results by default, because they often flood results
 * with many near-identical postings.
 */
export const COMPANY_TYPES = [
  "direct_employer",
  "staffing_agency",
  "training_placement",
  "unknown",
] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];

export const JOB_SOURCES = ["greenhouse", "lever", "ashby", "jsonld", "workday"] as const;
export type JobSource = (typeof JOB_SOURCES)[number];

export interface Salary {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: SalaryPeriod | null;
}

/** One job posting, normalized from any source, before it is matched to a canonical job. */
export interface NormalizedPosting {
  source: JobSource;
  sourceJobId: string;
  sourceUrl: string;
  companyName: string;
  companyDomain: string | null;
  title: string;
  descriptionText: string;
  locationText: string;
  country: Country | null;
  city: string | null;
  remoteType: RemoteType | null;
  salary: Salary | null;
  postedAt: Date | null;
  raw: unknown;
  /**
   * The source skipped fetching details because we already store this posting
   * (Workday needs one request per job). Only source, sourceJobId and
   * sourceUrl are reliable; ingest just marks the job as still open.
   */
  known?: boolean;
}
export * from "./profile";
