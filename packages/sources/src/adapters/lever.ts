import type { Country, NormalizedPosting, RemoteType, Salary, SalaryPeriod } from "@jobhunt/shared";
import { htmlToText, parseLocation } from "../normalize";
import type { CrawlTarget, SourceAdapter } from "../types";

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt?: number;
  country?: string;
  workplaceType?: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string; team?: string; department?: string };
  description?: string;
  lists?: { text: string; content: string }[];
  additional?: string;
  salaryRange?: { currency?: string; interval?: string; min?: number; max?: number };
}

/**
 * Lever public Postings API: https://github.com/lever/postings-api
 * Public and meant for job boards; no key needed for reading postings.
 *
 * Target: { source: "lever", slug: "palantir" }
 */
export const lever: SourceAdapter = {
  source: "lever",
  async fetchPostings(target: CrawlTarget, fetchImpl = fetch) {
    if (!target.slug) throw new Error("lever target needs a slug");
    const res = await fetchImpl(`https://api.lever.co/v0/postings/${encodeURIComponent(target.slug)}?mode=json`, {
      headers: { "user-agent": "JobHuntBot/0.1" },
    });
    if (!res.ok) throw new Error(`lever ${target.slug}: HTTP ${res.status}`);
    const data = (await res.json()) as LeverPosting[];
    if (!Array.isArray(data)) throw new Error(`lever ${target.slug}: unexpected response`);
    return data.map((p) => leverToPosting(p, target));
  },
};

const PERIODS: Record<string, SalaryPeriod> = {
  "per-year-salary": "year",
  "per-month-salary": "month",
  "per-hour-wage": "hour",
};

export function leverToPosting(p: LeverPosting, target: CrawlTarget): NormalizedPosting {
  const places = p.categories?.allLocations?.length ? p.categories.allLocations : [p.categories?.location].filter(Boolean);
  const locationText = (places as string[]).join(" | ");
  const loc = parseLocation(locationText);
  // `country` is the primary location's ISO code. Trust it for our markets;
  // otherwise one of the other locations may still be in the US or Taiwan.
  const code = p.country?.toUpperCase();
  const country: Country | null = code === "US" || code === "TW" ? code : loc.country;
  const workplace = p.workplaceType?.toLowerCase();
  const remoteType: RemoteType | null =
    workplace === "remote" || workplace === "hybrid" || workplace === "onsite" ? workplace : loc.remoteType;

  const lists = (p.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`).join("");
  const r = p.salaryRange;
  const salary: Salary | null =
    r && (r.min || r.max)
      ? { min: r.min ?? null, max: r.max ?? null, currency: r.currency ?? null, period: PERIODS[r.interval ?? ""] ?? null }
      : null;

  return {
    source: "lever",
    sourceJobId: p.id,
    sourceUrl: p.hostedUrl,
    companyName: target.companyName ?? target.slug!,
    companyDomain: target.domain ?? null,
    title: p.text.trim(),
    descriptionText: htmlToText(`${p.description ?? ""}${lists}${p.additional ?? ""}`),
    locationText,
    country,
    city: country && loc.country === country ? loc.city : null,
    remoteType,
    salary,
    postedAt: p.createdAt ? new Date(p.createdAt) : null,
    raw: { ...p, description: undefined, lists: undefined, additional: undefined, descriptionPlain: undefined, additionalPlain: undefined, descriptionBody: undefined, descriptionBodyPlain: undefined },
  };
}
