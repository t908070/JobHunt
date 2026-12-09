import { companies, jobPostings, jobs, type Db } from "@jobhunt/db";
import type { NormalizedPosting } from "@jobhunt/shared";
import {
  classifyCompany,
  classifyTitle,
  isLikelyRepost,
  jobFingerprint,
  normalizeCompanyName,
  normalizeTitle,
  REPOST_TITLE_SIMILARITY,
  simhash,
  type CrawlTarget,
} from "@jobhunt/sources";
import { and, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";

export interface IngestStats {
  fetched: number;
  outOfMarket: number;
  newJobs: number;
  /** New source ID, but matched to a job we already had. */
  reposts: number;
  unchanged: number;
  /** New to us but published before the cutoff, so not added. */
  tooOld: number;
  closed: number;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function upsertCompany(db: Db, target: CrawlTarget, name: string) {
  const normalizedName = normalizeCompanyName(name);
  const [row] = await db
    .insert(companies)
    .values({ name, normalizedName, websiteDomain: target.domain ?? null, crawlTarget: target })
    .onConflictDoUpdate({
      target: companies.normalizedName,
      set: { crawlTarget: target, websiteDomain: target.domain ?? null },
    })
    .returning();
  return row!;
}

/** Finds the canonical job for a posting: same source ID, then fingerprint, then fuzzy repost match. */
async function findCanonicalJob(
  tx: Tx,
  companyId: string,
  p: NormalizedPosting,
  key: { fingerprint: string; normalizedTitle: string; simhash: bigint },
): Promise<{ jobId: string; how: "same_posting" | "repost" } | null> {
  const [same] = await tx
    .select({ jobId: jobPostings.jobId })
    .from(jobPostings)
    .where(and(eq(jobPostings.source, p.source), eq(jobPostings.sourceJobId, p.sourceJobId)));
  if (same) return { jobId: same.jobId, how: "same_posting" };

  const [byFp] = await tx.select({ id: jobs.id }).from(jobs).where(eq(jobs.fingerprint, key.fingerprint));
  if (byFp) return { jobId: byFp.id, how: "repost" };

  // Similar titles at the same company (pg_trgm), then confirm in code.
  const candidates = await tx
    .select({
      id: jobs.id,
      normalizedTitle: jobs.normalizedTitle,
      country: jobs.country,
      city: jobs.city,
      simhash: jobs.descriptionSimhash,
    })
    .from(jobs)
    .where(
      and(
        eq(jobs.companyId, companyId),
        sql`similarity(${jobs.normalizedTitle}, ${key.normalizedTitle}) >= ${REPOST_TITLE_SIMILARITY}`,
      ),
    )
    .limit(20);
  const match = candidates.find((c) =>
    isLikelyRepost(c, { normalizedTitle: key.normalizedTitle, country: p.country, city: p.city, simhash: key.simhash }),
  );
  return match ? { jobId: match.id, how: "repost" } : null;
}

const postingKey = (source: string, id: string) => `${source}\u0000${id}`;
const CHUNK = 1000;

/** Marks postings (and their jobs) as still listed, in a few queries instead of two per posting. */
async function markSeen(db: Db, postings: NormalizedPosting[]): Promise<number> {
  let touched = 0;
  const bySource = new Map<NormalizedPosting["source"], string[]>();
  for (const p of postings) bySource.set(p.source, [...(bySource.get(p.source) ?? []), p.sourceJobId]);
  for (const [source, ids] of bySource) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const now = new Date();
      const rows = await db
        .update(jobPostings)
        .set({ lastSeenAt: now })
        .where(and(eq(jobPostings.source, source), inArray(jobPostings.sourceJobId, chunk)))
        .returning({ jobId: jobPostings.jobId });
      const jobIds = [...new Set(rows.map((r) => r.jobId))];
      if (jobIds.length) await db.update(jobs).set({ lastSeenAt: now, closedAt: null }).where(inArray(jobs.id, jobIds));
      touched += rows.length;
    }
  }
  return touched;
}

/**
 * Stores one company's current listing. Postings we already have are only marked
 * as still open; new ones are added if published on or after postedAfter (or with
 * no date); jobs no longer listed are closed.
 */
export async function ingestCompany(
  db: Db,
  target: CrawlTarget,
  postings: NormalizedPosting[],
  postedAfter?: Date,
): Promise<IngestStats> {
  const stats: IngestStats = { fetched: postings.length, outOfMarket: 0, newJobs: 0, reposts: 0, unchanged: 0, tooOld: 0, closed: 0 };
  const runStartedAt = new Date();
  const companyName = target.companyName ?? postings[0]?.companyName;
  if (!companyName) return stats;
  const company = await upsertCompany(db, target, companyName);
  const normalizedCompany = company.normalizedName;

  // Everything this company already has on file, in one query.
  const stored = new Set(
    (
      await db
        .select({ source: jobPostings.source, id: jobPostings.sourceJobId })
        .from(jobPostings)
        .innerJoin(jobs, eq(jobs.id, jobPostings.jobId))
        .where(eq(jobs.companyId, company.id))
    ).map((r) => postingKey(r.source, r.id)),
  );
  const seen = postings.filter((p) => p.known || stored.has(postingKey(p.source, p.sourceJobId)));
  stats.unchanged = await markSeen(db, seen);

  for (const p of postings) {
    if (p.known || stored.has(postingKey(p.source, p.sourceJobId))) continue;
    if (postedAfter && p.postedAt && p.postedAt < postedAfter) {
      stats.tooOld++;
      continue;
    }
    // Only markets we serve (TW, US). Remote jobs with no country are skipped for now.
    if (!p.country) {
      stats.outOfMarket++;
      continue;
    }
    const normalizedTitle = normalizeTitle(p.title);
    const key = {
      normalizedTitle,
      fingerprint: jobFingerprint({ normalizedCompany, normalizedTitle, country: p.country, city: p.city }),
      simhash: simhash(p.descriptionText),
    };
    const now = new Date();

    await db.transaction(async (tx) => {
      const found = await findCanonicalJob(tx, company.id, p, key);
      let jobId: string;
      if (found) {
        jobId = found.jobId;
        await tx
          .update(jobs)
          .set({
            lastSeenAt: now,
            closedAt: null,
            ...(found.how === "repost" ? { postingCount: sql`${jobs.postingCount} + 1`, applyUrl: p.sourceUrl } : {}),
          })
          .where(eq(jobs.id, jobId));
        if (found.how === "repost") stats.reposts++;
        else stats.unchanged++;
      } else {
        const [row] = await tx
          .insert(jobs)
          .values({
            companyId: company.id,
            title: p.title,
            normalizedTitle,
            descriptionText: p.descriptionText,
            country: p.country,
            city: p.city,
            locationText: p.locationText,
            remoteType: p.remoteType,
            ...classifyTitle(p.title),
            // A date in the future (Workday start dates) is not a posting date.
            postedAt: p.postedAt && p.postedAt < now ? p.postedAt : now,
            salaryMin: p.salary?.min ?? null,
            salaryMax: p.salary?.max ?? null,
            salaryCurrency: p.salary?.currency ?? null,
            salaryPeriod: p.salary?.period ?? null,
            applyUrl: p.sourceUrl,
            fingerprint: key.fingerprint,
            descriptionSimhash: key.simhash,
          })
          .returning({ id: jobs.id });
        jobId = row!.id;
        stats.newJobs++;
      }

      await tx
        .insert(jobPostings)
        .values({
          jobId,
          source: p.source,
          sourceJobId: p.sourceJobId,
          sourceUrl: p.sourceUrl,
          postedAt: p.postedAt,
          raw: p.raw as object,
        })
        .onConflictDoUpdate({
          target: [jobPostings.source, jobPostings.sourceJobId],
          set: { lastSeenAt: now, sourceUrl: p.sourceUrl },
        });
    });
  }

  // Jobs of this company we didn't see in this run are gone from the board: close them.
  const stale = await db
    .update(jobs)
    .set({ closedAt: runStartedAt })
    .where(and(eq(jobs.companyId, company.id), lt(jobs.lastSeenAt, runStartedAt), isNull(jobs.closedAt)))
    .returning({ id: jobs.id });
  stats.closed = stale.length;

  await rescoreCompany(db, company.id, true);
  return stats;
}

/** Recomputes company type and trust score from its open postings. Verified companies keep their type. */
export async function rescoreCompany(db: Db, companyId: string, fromCuratedAts: boolean) {
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId));
  if (!company) return;
  const sample = await db
    .select({ d: jobs.descriptionText })
    .from(jobs)
    .where(and(eq(jobs.companyId, companyId), isNull(jobs.closedAt), gt(jobs.lastSeenAt, sql`now() - interval '60 days'`)))
    .limit(50);
  const r = classifyCompany({
    verifiedType: company.verified ? company.companyType : null,
    fromCuratedAts,
    descriptions: sample.map((s) => s.d),
  });
  await db
    .update(companies)
    .set({ companyType: r.companyType, trustScore: r.trustScore, trustSignals: r.signals })
    .where(inArray(companies.id, [companyId]));
}
