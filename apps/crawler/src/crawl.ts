/**
 * Crawls every curated company once. Run with: pnpm crawl
 * Runs daily in GitHub Actions (.github/workflows/daily-crawl.yml). Each run adds
 * new jobs published in the last CRAWL_MAX_AGE_DAYS days (default 10), keeps
 * jobs we already store open while they are listed, and closes the rest.
 */
import { companies, createDb, jobPostings, jobs, type Db } from "@jobhunt/db";
import { getAdapter, normalizeCompanyName, type CrawlTarget } from "@jobhunt/sources";
import { and, eq } from "drizzle-orm";
import { ingestCompany } from "./ingest";
import { TARGETS } from "./targets";

const db = createDb();
// Optional: crawl one company by slug or name (`pnpm crawl appier`, `pnpm crawl NVIDIA`)
// or one source (`pnpm crawl lever`). Several may be given: `pnpm crawl greenhouse ashby`.
const MAX_AGE_DAYS = Number(process.env.CRAWL_MAX_AGE_DAYS) || 10;
const postedAfter = new Date(Date.now() - MAX_AGE_DAYS * 86_400_000);
const only = process.argv.slice(2).map((a) => a.toLowerCase());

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
const selected = TARGETS.filter(
  (t) => !only.length || only.some((o) => t.source === o || t.slug?.toLowerCase() === o || t.companyName?.toLowerCase() === o),
);
for (const target of selected) {
  const label = target.companyName ?? target.slug ?? target.url;
  try {
    const postings = await getAdapter(target.source).fetchPostings(target, fetch, {
      knownIds: await knownIds(db, target),
      postedAfter,
    });
    const s = await ingestCompany(db, target, postings, postedAfter);
    console.log(
      `${label}: fetched ${s.fetched}, new ${s.newJobs}, reposts ${s.reposts}, unchanged ${s.unchanged}, too old ${s.tooOld}, closed ${s.closed}, outside TW/US ${s.outOfMarket}`,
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
console.log(`Done: ${selected.length - failed} of ${selected.length} companies crawled, ${failed} failed.`);
// A few failures are normal (a site rate-limits us, a board moves) and are
// retried tomorrow. Fail the run, so the scheduled job shows red, only when
// many companies fail at once: then something is broken on our side.
process.exit(failed > Math.max(2, selected.length * 0.2) ? 1 : 0);
