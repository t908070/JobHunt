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
/** Job function, derived from the title (packages/sources/src/classify.ts). */
export const JOB_FUNCTIONS = [
  "software",
  "data_ai",
  "hardware",
  "product",
  "program",
  "design",
  "marketing",
  "sales",
  "customer",
  "operations",
  "finance",
  "hr",
  "legal",
  "other",
] as const;
export type JobFunction = (typeof JOB_FUNCTIONS)[number];

/** Seniority, derived from the title. A title with no level word counts as mid. */
export const SENIORITY_LEVELS = ["intern", "entry", "mid", "senior", "lead", "manager", "director"] as const;
export type Seniority = (typeof SENIORITY_LEVELS)[number];

/**
 * Areas to filter by. One area covers the city names our location parser
 * produces for it (compared case-insensitively), so "Bay Area" finds Mountain View too.
 */
export const METROS = {
  taipei: { country: "TW", cities: ["Taipei", "New Taipei"] },
  hsinchu: { country: "TW", cities: ["Hsinchu"] },
  taoyuan: { country: "TW", cities: ["Taoyuan"] },
  taichung: { country: "TW", cities: ["Taichung"] },
  tainan: { country: "TW", cities: ["Tainan"] },
  kaohsiung: { country: "TW", cities: ["Kaohsiung"] },
  sf_bay: {
    country: "US",
    cities: [
      "San Francisco", "Bay Area", "Mountain View", "Sunnyvale", "Palo Alto", "Menlo Park", "San Jose",
      "Santa Clara", "Oakland", "Redwood City", "San Mateo", "Cupertino", "South San Francisco", "Fremont",
    ],
  },
  seattle: { country: "US", cities: ["Seattle", "Bellevue", "Redmond", "Kirkland"] },
  new_york: { country: "US", cities: ["New York", "New York City", "Brooklyn", "Jersey City"] },
  austin: { country: "US", cities: ["Austin"] },
  boston: { country: "US", cities: ["Boston", "Cambridge"] },
  chicago: { country: "US", cities: ["Chicago"] },
  los_angeles: { country: "US", cities: ["Los Angeles", "Santa Monica", "Irvine", "Culver City"] },
  washington_dc: { country: "US", cities: ["Washington", "Washington DC", "Arlington", "Reston"] },
  atlanta: { country: "US", cities: ["Atlanta"] },
  denver: { country: "US", cities: ["Denver", "Boulder"] },
} as const satisfies Record<string, { country: Country; cities: readonly string[] }>;
export type Metro = keyof typeof METROS;

export * from "./profile";
