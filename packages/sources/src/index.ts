import type { JobSource } from "@jobhunt/shared";
import { ashby } from "./adapters/ashby";
import { greenhouse } from "./adapters/greenhouse";
import { jsonld } from "./adapters/jsonld";
import { lever } from "./adapters/lever";
import { workday } from "./adapters/workday";
import type { SourceAdapter } from "./types";

export * from "./types";
export * from "./normalize";
export * from "./dedupe";
export * from "./trust";
export * from "./classify";
export { extractJobPostings } from "./adapters/jsonld";
export { leverToPosting } from "./adapters/lever";
export { ashbyToPosting } from "./adapters/ashby";
export { marketFilter, parseWorkdayUrl, workdayJobId } from "./adapters/workday";

export const adapters: Partial<Record<JobSource, SourceAdapter>> = {
  greenhouse,
  lever,
  ashby,
  jsonld,
  workday,
};

export function getAdapter(source: JobSource): SourceAdapter {
  const a = adapters[source];
  if (!a) throw new Error(`No adapter for source "${source}" yet`);
  return a;
}
