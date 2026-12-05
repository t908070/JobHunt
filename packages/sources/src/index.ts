import type { JobSource } from "@jobhunt/shared";
import { greenhouse } from "./adapters/greenhouse";
import { jsonld } from "./adapters/jsonld";
import { workday } from "./adapters/workday";
import type { SourceAdapter } from "./types";

export * from "./types";
export * from "./normalize";
export * from "./dedupe";
export * from "./trust";
export { extractJobPostings } from "./adapters/jsonld";
export { marketFilter, parseWorkdayUrl, workdayJobId } from "./adapters/workday";

export const adapters: Partial<Record<JobSource, SourceAdapter>> = {
  greenhouse,
  jsonld,
  workday,
};

export function getAdapter(source: JobSource): SourceAdapter {
  const a = adapters[source];
  if (!a) throw new Error(`No adapter for source "${source}" yet`);
  return a;
}
