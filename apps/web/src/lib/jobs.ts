import "server-only";
import { METROS, type CompanyType, type Country, type JobFunction, type Metro, type RemoteType, type Seniority } from "@jobhunt/shared";
import { sql } from "@jobhunt/db";
import { getDb } from "./db";
import type { JobSort } from "./job-filter-keys";

/** Keep in sync with packages/sources/src/trust.ts TRUST_THRESHOLD. */
const TRUST_THRESHOLD = 30;
/** Each company gets at most this many results before others get a turn. */
const PER_COMPANY_BUCKET = 3;
export const PAGE_SIZE = 30;

export interface JobSearch {
  q?: string;
  country?: Country;
  /** Each filter keeps jobs matching any of its values; empty means no filter. */
  functions?: JobFunction[];
  levels?: Seniority[];
  metros?: Metro[];
  remote?: RemoteType[];
  /** Show staffing/training-placement companies and low-trust companies too. */
  includeAgencies?: boolean;
  page?: number;
  /** "relevant" (default) mixes companies; "newest" is by posting date. */
  sort?: JobSort;
  /** Signed-in user: hides jobs they applied to or hid (reposts included) and companies they blocked. */
  userId?: string;
}

export interface JobListItem {
  id: string;
  title: string;
  companyId: string;
  companyName: string;
  companyType: CompanyType;
  country: Country | null;
  city: string | null;
  remoteType: string | null;
  jobFunction: JobFunction;
  seniority: Seniority;
  applyUrl: string;
  postingCount: number;
  postedAt: Date;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

/** A parenthesized SQL list of bound values: ('a', 'b'). */
const list = (values: readonly string[]) => sql`(${sql.join(values.map((v) => sql`${v}`), sql`, `)})`;

type Facet = "functions" | "levels" | "metros" | "remote";

/**
 * The WHERE clause of a search (jobs j joined to companies c). `omit` leaves
 * one filter out, for counting that filter's own options.
 */
function conditions(s: JobSearch, omit?: Facet) {
  const q = s.q?.trim().toLowerCase();
  const like = q ? `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const functions = omit === "functions" ? [] : (s.functions ?? []);
  const levels = omit === "levels" ? [] : (s.levels ?? []);
  const remote = omit === "remote" ? [] : (s.remote ?? []);
  const cities = omit === "metros" ? [] : (s.metros ?? []).flatMap((m) => METROS[m].cities.map((c) => c.toLowerCase()));
  return sql`j.closed_at is null
    ${s.country ? sql`and j.country = ${s.country}` : sql``}
    ${functions.length ? sql`and j.job_function in ${list(functions)}` : sql``}
    ${levels.length ? sql`and j.seniority in ${list(levels)}` : sql``}
    ${remote.length ? sql`and j.remote_type in ${list(remote)}` : sql``}
    ${cities.length ? sql`and lower(j.city) in ${list(cities)}` : sql``}
    ${like ? sql`and (j.normalized_title like ${like} or lower(j.title) like ${like} or lower(c.name) like ${like})` : sql``}
    ${
      s.includeAgencies
        ? sql``
        : sql`and c.company_type not in ('staffing_agency', 'training_placement') and c.trust_score >= ${TRUST_THRESHOLD}`
    }
    ${
      s.userId
        ? sql`and not exists (select 1 from user_job_states u where u.user_id = ${s.userId} and u.job_id = j.id and u.state in ('applied', 'hidden'))
              and not exists (select 1 from applications a where a.user_id = ${s.userId} and a.job_id = j.id)
              and not exists (select 1 from user_company_blocks b where b.user_id = ${s.userId} and b.company_id = j.company_id)`
        : sql``
    }`;
}

export interface FilterCounts {
  functions: Partial<Record<JobFunction, number>>;
  levels: Partial<Record<Seniority, number>>;
  metros: Partial<Record<Metro, number>>;
  remote: Partial<Record<RemoteType, number>>;
}

/**
 * How many jobs each filter option would show. Each filter is counted with the
 * other filters applied but not itself, so picking "Senior" still shows how
 * many "Lead" jobs there are.
 */
export async function filterCounts(s: JobSearch): Promise<FilterCounts> {
  const db = getDb();
  const count = (column: string, omit: Facet) =>
    db.execute<{ k: string | null; n: number }>(sql`
      select ${sql.raw(column)} as k, count(*)::int as n
      from jobs j join companies c on c.id = j.company_id
      where ${conditions(s, omit)}
      group by 1`);
  const [functions, levels, cities, remote] = await Promise.all([
    count("j.job_function", "functions"),
    count("j.seniority", "levels"),
    count("lower(j.city)", "metros"),
    count("j.remote_type", "remote"),
  ]);
  const toRecord = (rows: { k: string | null; n: number }[]) =>
    Object.fromEntries(rows.filter((r) => r.k).map((r) => [r.k, r.n]));

  const byCity = toRecord(cities) as Record<string, number>;
  const metros: FilterCounts["metros"] = {};
  for (const [m, def] of Object.entries(METROS) as [Metro, (typeof METROS)[Metro]][]) {
    if (s.country && def.country !== s.country) continue;
    const n = def.cities.reduce((sum, c) => sum + (byCity[c.toLowerCase()] ?? 0), 0);
    if (n) metros[m] = n;
  }
  return { functions: toRecord(functions), levels: toRecord(levels), metros, remote: toRecord(remote) };
}

/**
 * Results interleave companies: each company's newest PER_COMPANY_BUCKET jobs come
 * first, then the next batch, so one company with hundreds of postings can't fill the page.
 */
export async function searchJobs(s: JobSearch): Promise<{ items: JobListItem[]; hasMore: boolean }> {
  const page = Math.max(1, s.page ?? 1);

  const rows = await getDb().execute<{
    id: string;
    title: string;
    company_id: string;
    company_name: string;
    company_type: CompanyType;
    country: Country | null;
    city: string | null;
    remote_type: string | null;
    job_function: JobFunction;
    seniority: Seniority;
    apply_url: string;
    posting_count: number;
    posted_at: string;
    first_seen_at: string;
    last_seen_at: string;
  }>(sql`
    with matched as (
      select j.*, c.name as company_name, c.company_type,
             row_number() over (partition by j.company_id order by j.posted_at desc) as rn
      from jobs j
      join companies c on c.id = j.company_id
      where ${conditions(s)}
    )
    select id, title, company_id, company_name, company_type, country, city, remote_type, job_function, seniority, apply_url,
           posting_count, posted_at, first_seen_at, last_seen_at
    from matched
    order by ${s.sort === "newest" ? sql`posted_at desc` : sql`(rn - 1) / ${PER_COMPANY_BUCKET}, posted_at desc`}, id
    limit ${PAGE_SIZE + 1} offset ${(page - 1) * PAGE_SIZE}
  `);

  const items = rows.slice(0, PAGE_SIZE).map((r) => ({
    id: r.id,
    title: r.title,
    companyId: r.company_id,
    companyName: r.company_name,
    companyType: r.company_type,
    country: r.country,
    city: r.city,
    remoteType: r.remote_type,
    jobFunction: r.job_function,
    seniority: r.seniority,
    applyUrl: r.apply_url,
    postingCount: Number(r.posting_count),
    postedAt: new Date(r.posted_at),
    firstSeenAt: new Date(r.first_seen_at),
    lastSeenAt: new Date(r.last_seen_at),
  }));
  return { items, hasMore: rows.length > PAGE_SIZE };
}
