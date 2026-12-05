import "server-only";
import type { CompanyType, Country } from "@jobhunt/shared";
import { sql } from "@jobhunt/db";
import { getDb } from "./db";

/** Keep in sync with packages/sources/src/trust.ts TRUST_THRESHOLD. */
const TRUST_THRESHOLD = 30;
/** Each company gets at most this many results before others get a turn. */
const PER_COMPANY_BUCKET = 3;
export const PAGE_SIZE = 30;

export interface JobSearch {
  q?: string;
  country?: Country;
  /** Show staffing/training-placement companies and low-trust companies too. */
  includeAgencies?: boolean;
  page?: number;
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
  applyUrl: string;
  postingCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

/**
 * Results interleave companies: each company's newest PER_COMPANY_BUCKET jobs come
 * first, then the next batch, so one company with hundreds of postings can't fill the page.
 */
export async function searchJobs(s: JobSearch): Promise<{ items: JobListItem[]; hasMore: boolean }> {
  const page = Math.max(1, s.page ?? 1);
  const q = s.q?.trim().toLowerCase();
  const like = q ? `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;

  const rows = await getDb().execute<{
    id: string;
    title: string;
    company_id: string;
    company_name: string;
    company_type: CompanyType;
    country: Country | null;
    city: string | null;
    remote_type: string | null;
    apply_url: string;
    posting_count: number;
    first_seen_at: string;
    last_seen_at: string;
  }>(sql`
    with matched as (
      select j.*, c.name as company_name, c.company_type,
             row_number() over (partition by j.company_id order by j.first_seen_at desc) as rn
      from jobs j
      join companies c on c.id = j.company_id
      where j.closed_at is null
        ${s.country ? sql`and j.country = ${s.country}` : sql``}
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
        }
    )
    select id, title, company_id, company_name, company_type, country, city, remote_type, apply_url,
           posting_count, first_seen_at, last_seen_at
    from matched
    order by (rn - 1) / ${PER_COMPANY_BUCKET}, first_seen_at desc, id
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
    applyUrl: r.apply_url,
    postingCount: Number(r.posting_count),
    firstSeenAt: new Date(r.first_seen_at),
    lastSeenAt: new Date(r.last_seen_at),
  }));
  return { items, hasMore: rows.length > PAGE_SIZE };
}
