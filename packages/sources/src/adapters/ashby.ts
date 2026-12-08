import type { Country, NormalizedPosting, RemoteType, Salary, SalaryPeriod } from "@jobhunt/shared";
import { countryFromName, htmlToText, parseLocation } from "../normalize";
import type { CrawlTarget, SourceAdapter } from "../types";

interface AshbyAddress {
  postalAddress?: { addressCountry?: string; addressRegion?: string; addressLocality?: string };
}
interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location?: string; address?: AshbyAddress }[];
  address?: AshbyAddress;
  isListed?: boolean;
  isRemote?: boolean;
  workplaceType?: string;
  publishedAt?: string;
  jobUrl: string;
  descriptionHtml?: string;
  compensation?: {
    compensationTiers?: {
      components?: { compensationType?: string; interval?: string; currencyCode?: string | null; minValue?: number | null; maxValue?: number | null }[];
    }[];
  };
}

/**
 * Ashby public Job Postings API: https://developers.ashbyhq.com/docs/public-job-posting-api
 * Public and meant for job boards; no key needed.
 *
 * Target: { source: "ashby", slug: "openai" }
 */
export const ashby: SourceAdapter = {
  source: "ashby",
  async fetchPostings(target: CrawlTarget, fetchImpl = fetch) {
    if (!target.slug) throw new Error("ashby target needs a slug");
    const res = await fetchImpl(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(target.slug)}?includeCompensation=true`,
      { headers: { "user-agent": "JobHuntBot/0.1" } },
    );
    if (!res.ok) throw new Error(`ashby ${target.slug}: HTTP ${res.status}`);
    const data = (await res.json()) as { jobs?: AshbyJob[] };
    if (!Array.isArray(data.jobs)) throw new Error(`ashby ${target.slug}: unexpected response`);
    return data.jobs.filter((j) => j.isListed !== false).map((j) => ashbyToPosting(j, target));
  },
};

const PERIODS: Record<string, SalaryPeriod> = { "1 YEAR": "year", "1 MONTH": "month", "1 HOUR": "hour" };

export function ashbyToPosting(j: AshbyJob, target: CrawlTarget): NormalizedPosting {
  const places = [{ location: j.location, address: j.address }, ...(j.secondaryLocations ?? [])];
  const locationText = places.map((p) => p.location).filter(Boolean).join(" | ");
  const loc = parseLocation(locationText);
  // The structured country of any location, primary first, then the location text.
  const country: Country | null =
    places.map((p) => countryFromName(p.address?.postalAddress?.addressCountry)).find(Boolean) ?? loc.country;
  const primary = parseLocation(j.location ?? "");
  const city = primary.country === country ? primary.city : country && loc.country === country ? loc.city : null;

  const workplace = j.workplaceType?.toLowerCase();
  const remoteType: RemoteType | null =
    workplace === "remote" ? "remote" : workplace === "hybrid" ? "hybrid" : workplace === "onsite" ? "onsite" : j.isRemote ? "remote" : loc.remoteType;

  const pay = j.compensation?.compensationTiers?.flatMap((t) => t.components ?? []).find((c) => c.compensationType === "Salary");
  const salary: Salary | null =
    pay && (pay.minValue || pay.maxValue)
      ? { min: pay.minValue ?? null, max: pay.maxValue ?? null, currency: pay.currencyCode ?? null, period: PERIODS[pay.interval ?? ""] ?? null }
      : null;

  return {
    source: "ashby",
    sourceJobId: j.id,
    sourceUrl: j.jobUrl,
    companyName: target.companyName ?? target.slug!,
    companyDomain: target.domain ?? null,
    title: j.title.trim(),
    descriptionText: htmlToText(j.descriptionHtml ?? ""),
    locationText,
    country,
    city,
    remoteType,
    salary,
    postedAt: j.publishedAt ? new Date(j.publishedAt) : null,
    raw: { ...j, descriptionHtml: undefined, descriptionPlain: undefined },
  };
}
