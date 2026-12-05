/**
 * Crawls every curated company once. Run with: pnpm crawl
 * Phase 1 moves this into a scheduled background job (Inngest), once or twice a day.
 */
import { companies, createDb, jobPostings, jobs, type Db } from "@jobhunt/db";
import { getAdapter, normalizeCompanyName, type CrawlTarget } from "@jobhunt/sources";
import { and, eq } from "drizzle-orm";
import { ingestCompany } from "./ingest";
import { TARGETS } from "./targets";

const db = createDb();
// Optional: crawl one company by slug or name, e.g. `pnpm crawl appier` or `pnpm crawl NVIDIA`.
const only = process.argv[2]?.toLowerCase();

/** Source job IDs we already store for this company, so sources like Workday skip their details. */
async function knownIds(db: Db, target: CrawlTarget): Promise<Set<string>> {
  if (!target.companyName) return new Set();
  const rows = await db
    .select({ id: jobPostings.sourceJobId })
    .from(jobPostings)
    .innerJoin(jobs, eq(jobs.id, jobPostings.jobId))
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(jobPostings.source, target.source), eq(companies.normalizedName, normalizeCompanyName(target.companyName))));
  return new Set(rows.map((r) => r.id));
}

let failed = 0;
const selected = TARGETS.filter((t) => !only || t.slug?.toLowerCase() === only || t.companyName?.toLowerCase() === only);
for (const target of selected) {
  const label = target.companyName ?? target.slug ?? target.url;
  try {
    const postings = await getAdapter(target.source).fetchPostings(target, fetch, { knownIds: await knownIds(db, target) });
    const s = await ingestCompany(db, target, postings);
    console.log(
      `${label}: fetched ${s.fetched}, new ${s.newJobs}, reposts ${s.reposts}, unchanged ${s.unchanged}, closed ${s.closed}, outside TW/US ${s.outOfMarket}`,
    );
  } catch (err) {
    // A failed fetch must not close that company's jobs, so we skip ingest entirely.
    failed++;
    console.error(`${label}: FAILED`, err instanceof Error ? err.message : err);
  }
  // Be polite to the source.
  await new Promise((r) => setTimeout(r, 1000));
}

await db.$client.end();
process.exit(failed ? 1 : 0);
