/**
 * Crawls every curated company once. Run with: pnpm crawl
 * Phase 1 moves this into a scheduled background job (Inngest), once or twice a day.
 */
import { createDb } from "@jobhunt/db";
import { getAdapter } from "@jobhunt/sources";
import { ingestCompany } from "./ingest";
import { TARGETS } from "./targets";

const db = createDb();
const only = process.argv[2]; // optional: crawl one slug, e.g. `pnpm crawl appier`

let failed = 0;
for (const target of TARGETS.filter((t) => !only || t.slug === only)) {
  const label = target.slug ?? target.url;
  try {
    const postings = await getAdapter(target.source).fetchPostings(target);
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
