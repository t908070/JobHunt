import type { JobSource, NormalizedPosting } from "@jobhunt/shared";

/** One company to crawl. New companies are added as data, not code. */
export interface CrawlTarget {
  source: JobSource;
  /** ATS board slug (greenhouse/lever/ashby). */
  slug?: string;
  /** Career page URL (jsonld), or the Workday career site URL. */
  url?: string;
  /** Overrides the name the source reports, e.g. to use the legal or local name. */
  companyName?: string;
  domain?: string;
}

export interface FetchOptions {
  /** Source job IDs we already store, so a source can skip fetching their details. */
  knownIds?: Set<string>;
  /** Skip fetching details of new postings published before this date. */
  postedAfter?: Date;
}

/**
 * A job source. To add a region or an ATS, write one adapter.
 * Adapters only fetch and normalize; matching reposts and scoring companies
 * happens once, in the ingest step, for every source.
 */
export interface SourceAdapter {
  source: JobSource;
  fetchPostings(target: CrawlTarget, fetchImpl?: typeof fetch, options?: FetchOptions): Promise<NormalizedPosting[]>;
}
