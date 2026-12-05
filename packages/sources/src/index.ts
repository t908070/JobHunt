import type { JobSource } from "@jobhunt/shared";
import { greenhouse } from "./adapters/greenhouse";
import { jsonld } from "./adapters/jsonld";
import type { SourceAdapter } from "./types";

export * from "./types";
export * from "./normalize";
export * from "./dedupe";
export * from "./trust";
export { extractJobPostings } from "./adapters/jsonld";

export const adapters: Partial<Record<JobSource, SourceAdapter>> = {
  greenhouse,
  jsonld,
};

export function getAdapter(source: JobSource): SourceAdapter {
  const a = adapters[source];
  if (!a) throw new Error(`No adapter for source "${source}" yet`);
  return a;
}
