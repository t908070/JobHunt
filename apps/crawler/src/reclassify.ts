/**
 * Recomputes job function and seniority for every job from its title.
 * Run after changing the rules in packages/sources/src/classify.ts: pnpm reclassify
 */
import { createDb, jobs } from "@jobhunt/db";
import { classifyTitle } from "@jobhunt/sources";
import { eq } from "drizzle-orm";

const db = createDb();
const rows = await db.select({ id: jobs.id, title: jobs.title, jobFunction: jobs.jobFunction, seniority: jobs.seniority }).from(jobs);
let changed = 0;
for (const r of rows) {
  const c = classifyTitle(r.title);
  if (c.jobFunction === r.jobFunction && c.seniority === r.seniority) continue;
  await db.update(jobs).set(c).where(eq(jobs.id, r.id));
  changed++;
}
console.log(`Reclassified ${changed} of ${rows.length} jobs.`);
await db.$client.end();
