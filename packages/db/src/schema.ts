import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  COMPANY_TYPES,
  COUNTRIES,
  JOB_FUNCTIONS,
  JOB_SOURCES,
  LOCALES,
  REMOTE_TYPES,
  SALARY_PERIODS,
  SENIORITY_LEVELS,
  type ProfileData,
} from "@jobhunt/shared";

// Columns are camelCase in TypeScript and snake_case in Postgres (casing: "snake_case").

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const countryEnum = pgEnum("country", COUNTRIES);
export const localeEnum = pgEnum("locale", LOCALES);
export const salaryPeriodEnum = pgEnum("salary_period", SALARY_PERIODS);
export const remoteTypeEnum = pgEnum("remote_type", REMOTE_TYPES);
export const companyTypeEnum = pgEnum("company_type", COMPANY_TYPES);
export const jobSourceEnum = pgEnum("job_source", JOB_SOURCES);
export const jobFunctionEnum = pgEnum("job_function", JOB_FUNCTIONS);
export const seniorityEnum = pgEnum("seniority", SENIORITY_LEVELS);

// ───────────────────────── Users ─────────────────────────

// The four auth tables follow Better Auth's model (user, session, account, verification).
// `users` also holds our own profile fields.

export const users = pgTable("users", {
  id: id(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  name: text().notNull().default(""),
  image: text(),
  /**
   * UI language. Set at sign-up from the language the user was browsing in,
   * changed by the language switcher, applied again at every sign-in.
   */
  locale: localeEnum().notNull().default("zh-TW"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Sign-in methods: "credential" (hashed password) or an OAuth provider such as Google. */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: text().notNull(),
    accountId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

/** Short-lived tokens: email verification, password reset. */
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// ───────────────────────── Companies ─────────────────────────

export const companies = pgTable(
  "companies",
  {
    id: id(),
    name: text().notNull(),
    /** Lowercased, legal suffixes removed ("Inc.", "股份有限公司"...): used to merge duplicates. */
    normalizedName: text().notNull(),
    websiteDomain: text(),
    country: countryEnum(),
    companyType: companyTypeEnum().notNull().default("unknown"),
    /**
     * 0–100. Starts at 50; rises when the company is on our curated list or posts
     * on its own ATS, and falls with staffing/training signals. Search hides
     * companies below the threshold by default.
     */
    trustScore: integer().notNull().default(50),
    /** Why the score is what it is, e.g. [{ signal: "curated_list", delta: +40 }]. Shown to admins. */
    trustSignals: jsonb().$type<{ signal: string; delta: number; detail?: string }[]>().notNull().default([]),
    /** True when a person checked this company. Heuristics never override a verified type. */
    verified: boolean().notNull().default(false),
    /** Where we crawl this company from, e.g. { source: "greenhouse", slug: "appier" }. */
    crawlTarget: jsonb().$type<{ source: string; slug?: string; url?: string }>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("companies_normalized_name_idx").on(t.normalizedName)],
);

// ───────────────────────── Jobs ─────────────────────────
//
// A canonical job is the job itself; job_postings are each time we saw it.
// When a company reposts a job (new ID, same role) the new posting is attached
// to the existing canonical job. So "applied" and "hidden" states stick, and the
// repost doesn't show up as a new job.

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    companyId: uuid()
      .notNull()
      .references(() => companies.id),
    title: text().notNull(),
    normalizedTitle: text().notNull(),
    descriptionText: text().notNull(),
    country: countryEnum(),
    city: text(),
    locationText: text(),
    remoteType: remoteTypeEnum(),
    /** From the title (classifyTitle in @jobhunt/sources); `pnpm reclassify` recomputes it. */
    jobFunction: jobFunctionEnum().notNull().default("other"),
    seniority: seniorityEnum().notNull().default("mid"),
    salaryMin: numeric({ mode: "number" }),
    salaryMax: numeric({ mode: "number" }),
    salaryCurrency: text(),
    salaryPeriod: salaryPeriodEnum(),
    applyUrl: text().notNull(),
    /** sha256(company | title | country | city): exact repost match. */
    fingerprint: text().notNull(),
    /** 64-bit SimHash of the description, used to find reposts whose title changed slightly. */
    descriptionSimhash: bigint({ mode: "bigint" }).notNull(),
    /** How many separate postings (reposts) we've linked to this job. */
    postingCount: integer().notNull().default(1),
    /**
     * When the company first posted it: the source's date, or when we first saw
     * it if the source gives none (never later than that). A repost keeps the
     * original date, so it doesn't come back as new.
     */
    postedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    firstSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Set when the job disappears from every source. */
    closedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("jobs_fingerprint_idx").on(t.fingerprint),
    index("jobs_company_idx").on(t.companyId),
    index("jobs_country_last_seen_idx").on(t.country, t.lastSeenAt),
    index("jobs_function_idx").on(t.jobFunction),
    index("jobs_seniority_idx").on(t.seniority),
    index("jobs_posted_at_idx").on(t.postedAt),
    // Trigram index: substring search that also works for Chinese, which has no spaces.
    index("jobs_title_trgm_idx").using("gin", sql`${t.normalizedTitle} gin_trgm_ops`),
  ],
);

export const jobPostings = pgTable(
  "job_postings",
  {
    id: id(),
    jobId: uuid()
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    source: jobSourceEnum().notNull(),
    sourceJobId: text().notNull(),
    sourceUrl: text().notNull(),
    postedAt: timestamp({ withTimezone: true }),
    firstSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    raw: jsonb().notNull(),
  },
  (t) => [
    uniqueIndex("job_postings_source_idx").on(t.source, t.sourceJobId),
    index("job_postings_job_idx").on(t.jobId),
  ],
);

// ───────────────────────── Per-user state ─────────────────────────

export const userJobStateEnum = pgEnum("user_job_state", ["saved", "applied", "hidden"]);

/** Keyed by the canonical job, so a repost of an applied/hidden job stays out of results. */
export const userJobStates = pgTable(
  "user_job_states",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jobId: uuid()
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    state: userJobStateEnum().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.jobId] })],
);

/** "Never show me this company again." */
export const userCompanyBlocks = pgTable(
  "user_company_blocks",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    companyId: uuid()
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.companyId] })],
);

/** User reports ("fake company", "staffing agency", "closed job"). They feed the trust score. */
export const companyReports = pgTable("company_reports", {
  id: id(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  companyId: uuid()
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  reason: text({ enum: ["fake", "staffing_agency", "training_placement", "spam", "other"] }).notNull(),
  note: text(),
  createdAt: createdAt(),
});

// ───────────────────────── Resumes ─────────────────────────
//
// The source of truth is editable text (Markdown or JSON Resume), not a PDF, so
// the AI editor can change it and show diffs. PDF is an export.

export const resumes = pgTable("resumes", {
  id: id(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text().notNull(),
  format: text({ enum: ["markdown", "json_resume"] }).notNull().default("markdown"),
  /** Uploaded original (Supabase Storage / S3 key), kept for re-parsing. */
  originalFileKey: text(),
  originalFileName: text(),
  originalMimeType: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const resumeVersions = pgTable(
  "resume_versions",
  {
    id: id(),
    resumeId: uuid()
      .notNull()
      .references(() => resumes.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    content: text().notNull(),
    parentVersionId: uuid(),
    origin: text({ enum: ["upload", "manual", "skill_run"] }).notNull(),
    skillRunId: uuid(),
    /** Set when this version was tailored for a specific job. */
    targetJobId: uuid().references(() => jobs.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("resume_versions_resume_version_idx").on(t.resumeId, t.version)],
);

/**
 * One profile per user: parsed from a resume, then reviewed and edited by the
 * user. Read by the autofill extension. Stored as one JSON document because it
 * is always read and written whole; its shape is profileDataSchema.
 */
export const profiles = pgTable("profiles", {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  data: jsonb().$type<ProfileData>().notNull(),
  /** The upload the profile was last filled from. */
  sourceResumeId: uuid().references(() => resumes.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ───────────────────────── Applications ─────────────────────────

export const applicationStatusEnum = pgEnum("application_status", [
  "applied",
  "screening",
  "interviewing",
  "offer",
  "rejected",
  "withdrawn",
  "ghosted",
]);

export const applications = pgTable(
  "applications",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jobId: uuid()
      .notNull()
      .references(() => jobs.id),
    resumeVersionId: uuid().references(() => resumeVersions.id, { onDelete: "set null" }),
    status: applicationStatusEnum().notNull().default("applied"),
    appliedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("applications_user_job_idx").on(t.userId, t.jobId)],
);

// ───────────────────────── Skills ─────────────────────────

export const skills = pgTable("skills", {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  description: text().notNull(),
  kind: text({ enum: ["prompt_only", "needs_sandbox"] }).notNull(),
  /** e.g. https://github.com/alexyc9381/hiring-panel-skill */
  sourceRepo: text().notNull(),
  /** Pinned commit, so upstream changes never reach users unreviewed. */
  sourceCommit: text().notNull(),
  license: text().notNull(),
  /** Copyright notice we must show (MIT and most licenses require it). */
  attribution: text().notNull(),
  reviewStatus: text({ enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  /** SKILL.md and any files, as reviewed. */
  files: jsonb().$type<Record<string, string>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const skillRuns = pgTable(
  "skill_runs",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    skillId: uuid()
      .notNull()
      .references(() => skills.id),
    resumeVersionId: uuid().references(() => resumeVersions.id, { onDelete: "set null" }),
    jobId: uuid().references(() => jobs.id, { onDelete: "set null" }),
    status: text({ enum: ["queued", "running", "succeeded", "failed"] }).notNull().default("queued"),
    output: jsonb(),
    inputTokens: integer(),
    outputTokens: integer(),
    /** For per-user quotas and pricing. */
    costUsd: numeric({ precision: 10, scale: 4, mode: "number" }),
    createdAt: createdAt(),
    finishedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("skill_runs_user_idx").on(t.userId, t.createdAt)],
);

// ───────────────────────── Integrations ─────────────────────────

export const connectedAccounts = pgTable(
  "connected_accounts",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text({ enum: ["google", "microsoft", "forwarding_inbox"] }).notNull(),
    providerAccountId: text().notNull(),
    /** Encrypted at the application layer; never stored in plain text. */
    encryptedTokens: text(),
    scopes: text().array(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("connected_accounts_provider_idx").on(t.provider, t.providerAccountId)],
);

/**
 * Job-related emails read from a connected inbox (Gmail OAuth, with the user's consent).
 * We keep only what tracking needs (sender, subject, classification), not full bodies.
 * A classified email moves the matching application, e.g. a rejection sets status "rejected".
 */
export const emailEvents = pgTable(
  "email_events",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    connectedAccountId: uuid()
      .notNull()
      .references(() => connectedAccounts.id, { onDelete: "cascade" }),
    /** Gmail message ID: makes re-syncs idempotent. */
    providerMessageId: text().notNull(),
    fromAddress: text().notNull(),
    subject: text().notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull(),
    classification: text({
      enum: ["application_received", "interview_request", "assessment", "rejection", "offer", "other"],
    }),
    /** Short excerpt shown in the tracker so the user can see why we classified it. */
    snippet: text(),
    applicationId: uuid().references(() => applications.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("email_events_message_idx").on(t.connectedAccountId, t.providerMessageId),
    index("email_events_application_idx").on(t.applicationId),
  ],
);
