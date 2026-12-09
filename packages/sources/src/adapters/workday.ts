import type { Country, NormalizedPosting } from "@jobhunt/shared";
import { countryFromName, htmlToText, parseLocation } from "../normalize";
import type { CrawlTarget, FetchOptions, SourceAdapter } from "../types";

/**
 * Workday career sites (*.myworkdayjobs.com), used by many large US employers
 * and some with Taiwan offices (NVIDIA, Micron, Intel…).
 *
 * Workday has no documented public API. Every Workday career site loads its
 * listings from the same JSON endpoints in the browser
 * (/wday/cxs/{tenant}/{site}/jobs and /wday/cxs/{tenant}/{site}{externalPath}),
 * and we read those, politely: two requests at a time, a pause between them,
 * Retry-After honored on 429, and job details only for postings we haven't
 * stored yet.
 *
 * Target: { source: "workday", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite" }
 */

const PAGE_SIZE = 20; // Workday's maximum
const DETAIL_CONCURRENCY = 2;
const PAUSE_MS = 500;
/** A safety stop. Hitting it fails the crawl, so a cut-off listing never closes jobs. */
const MAX_JOBS = 10_000;

const HEADERS = {
  accept: "application/json",
  "content-type": "application/json",
  "accept-language": "en-US",
  // Workday serves an HTML page instead of JSON to requests without a user agent.
  "user-agent": "JobHuntBot/0.1",
};

interface Site {
  origin: string;
  tenant: string;
  site: string;
}

/** "https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite" → origin, tenant, site. */
export function parseWorkdayUrl(url: string): Site {
  const u = new URL(url);
  if (!u.hostname.endsWith(".myworkdayjobs.com")) throw new Error(`Not a Workday career site: ${url}`);
  const tenant = u.hostname.split(".")[0]!;
  const parts = u.pathname.split("/").filter(Boolean);
  // Drop a leading locale segment such as "en-US".
  const site = parts.find((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p));
  if (!site) throw new Error(`No career site name in ${url}`);
  return { origin: u.origin, tenant, site };
}

interface Facet {
  facetParameter: string;
  descriptor?: string;
  values?: (FacetValue | Facet)[];
}
interface FacetValue {
  descriptor: string;
  id: string;
  count?: number;
}
interface ListPosting {
  title: string;
  externalPath: string;
  locationsText?: string;
  postedOn?: string;
  bulletFields?: string[];
}
interface ListResponse {
  total?: number;
  jobPostings?: ListPosting[];
  facets?: Facet[];
}
interface DetailResponse {
  jobPostingInfo: {
    id: string;
    title: string;
    jobDescription?: string;
    location?: string;
    additionalLocations?: string[];
    postedOn?: string;
    startDate?: string;
    timeType?: string;
    jobReqId?: string;
    remoteType?: string;
    externalUrl: string;
    country?: { descriptor?: string };
    jobRequisitionLocation?: { descriptor?: string; country?: { descriptor?: string; alpha2Code?: string } };
  };
  hiringOrganization?: { name?: string };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Workday sometimes answers with an HTML page for a moment, and rate-limits with
 * 429. We retry a few times, waiting as long as Retry-After asks, and then give
 * up: the company is crawled again on the next run. We never disguise the
 * crawler to get around a limit.
 */
async function getJson<T>(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<T> {
  let lastError = "";
  let wait = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await sleep(wait);
    const res = await fetchImpl(url, { ...init, headers: HEADERS });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.includes("json")) return (await res.json()) as T;
    lastError = `HTTP ${res.status} ${type.split(";")[0]}`;
    if (res.status === 404 || (res.status >= 400 && res.status < 429)) break;
    const retryAfter = Number(res.headers.get("retry-after"));
    wait = res.status === 429 ? Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 15_000 * 2 ** attempt, 120_000) : 1000 * 2 ** (attempt + 1);
  }
  throw new Error(`workday ${url}: ${lastError}`);
}


function flatten(facets: Facet[] = []): Facet[] {
  return facets.flatMap((f) => [f, ...flatten((f.values ?? []).filter((v): v is Facet => "facetParameter" in v))]);
}

/**
 * Picks a filter that keeps only US and Taiwan jobs. Sites name their facets
 * differently (locationCountry, Location_Country, locationHierarchy1, …), so we
 * look for a facet whose values are country names; failing that, a location
 * facet whose places we can place in the US or Taiwan. Null means no usable
 * facet: we then fetch everything and filter each posting.
 */
export function marketFilter(facets: Facet[] = []): Record<string, string[]> | null {
  const all = flatten(facets);
  const valuesOf = (f: Facet) => (f.values ?? []).filter((v): v is FacetValue => !("facetParameter" in v));

  for (const f of all) {
    const ids = valuesOf(f)
      .filter((v) => countryFromName(v.descriptor))
      .map((v) => v.id);
    if (ids.length) return { [f.facetParameter]: ids };
  }
  for (const f of all.filter((f) => /location/i.test(f.facetParameter))) {
    const values = valuesOf(f);
    if (!values.length) continue;
    const ids = values.filter((v) => parseLocation(v.descriptor).country).map((v) => v.id);
    if (ids.length) return { [f.facetParameter]: ids };
  }
  return null;
}

/** The posting's stable ID: tenant + the last path segment, e.g. "nvidia:Senior-Engineer_JR2024950". */
export function workdayJobId(tenant: string, externalPath: string) {
  return `${tenant}:${externalPath.split("/").filter(Boolean).pop()}`;
}

/** "Posted Today", "Posted 3 Days Ago", "Posted 30+ Days Ago" → a date (approximate). */
function postedOnToDate(text: string | undefined, now = new Date()): Date | null {
  if (!text) return null;
  if (/today/i.test(text)) return now;
  if (/yesterday/i.test(text)) return new Date(now.getTime() - 86_400_000);
  const days = text.match(/(\d+)\+?\s*days?/i)?.[1];
  return days ? new Date(now.getTime() - Number(days) * 86_400_000) : null;
}

export function detailToPosting(d: DetailResponse, target: CrawlTarget, tenant: string, externalPath: string): NormalizedPosting {
  const info = d.jobPostingInfo;
  const places = [info.location, ...(info.additionalLocations ?? [])].filter(Boolean) as string[];
  const locationText = places.join(" | ");
  const loc = parseLocation(locationText);
  const alpha2 = info.jobRequisitionLocation?.country?.alpha2Code?.toUpperCase();
  const countryName = (info.jobRequisitionLocation?.country?.descriptor ?? info.country?.descriptor ?? "").toLowerCase();
  const country: Country | null =
    alpha2 === "US" || alpha2 === "TW" ? alpha2 : (countryFromName(countryName) ?? (alpha2 ? null : loc.country));
  const remote = info.remoteType ? parseLocation(info.remoteType).remoteType : null;

  return {
    source: "workday",
    sourceJobId: workdayJobId(tenant, externalPath),
    sourceUrl: info.externalUrl,
    // hiringOrganization is often a legal entity ("TW07 NVIDIA Singapore … Taiwan Branch").
    companyName: target.companyName ?? d.hiringOrganization?.name ?? tenant,
    companyDomain: target.domain ?? null,
    title: info.title.trim(),
    descriptionText: htmlToText(info.jobDescription ?? ""),
    locationText,
    country,
    // A job listed in several cities has no single city, as with other sources.
    city: country && loc.country === country ? loc.city : null,
    remoteType: remote ?? loc.remoteType,
    salary: null,
    postedAt: info.startDate ? new Date(info.startDate) : postedOnToDate(info.postedOn),
    raw: { ...info, jobDescription: undefined },
  };
}

export const workday: SourceAdapter = {
  source: "workday",
  async fetchPostings(target: CrawlTarget, fetchImpl = fetch, options: FetchOptions = {}) {
    if (!target.url) throw new Error("workday target needs a url");
    const { origin, tenant, site } = parseWorkdayUrl(target.url);
    const base = `${origin}/wday/cxs/${tenant}/${site}`;
    const list = (offset: number, appliedFacets: Record<string, string[]>) =>
      getJson<ListResponse>(fetchImpl, `${base}/jobs`, {
        method: "POST",
        body: JSON.stringify({ appliedFacets, limit: PAGE_SIZE, offset, searchText: "" }),
      });

    const first = await list(0, {});
    const filter = marketFilter(first.facets);
    const firstFiltered = filter ? await list(0, filter) : first;
    // Only the first page reports the total; later pages say 0.
    const total = firstFiltered.total ?? 0;
    if (total > MAX_JOBS) throw new Error(`workday ${tenant}: ${total} jobs is over the ${MAX_JOBS} limit`);

    const listed: ListPosting[] = [...(firstFiltered.jobPostings ?? [])];
    for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) {
      await sleep(PAUSE_MS);
      const page = await list(offset, filter ?? {});
      if (!page.jobPostings?.length) break;
      listed.push(...page.jobPostings);
    }
    if (listed.length < total * 0.95) {
      // A short listing would close jobs that are still open.
      throw new Error(`workday ${tenant}: listed ${listed.length} of ${total} jobs`);
    }

    const seen = new Set<string>();
    const out: NormalizedPosting[] = [];
    const toFetch: ListPosting[] = [];
    for (const p of listed) {
      const id = workdayJobId(tenant, p.externalPath);
      if (seen.has(id)) continue;
      seen.add(id);
      if (options.knownIds?.has(id)) {
        // Already stored: only confirm it's still listed, without fetching details again.
        out.push(knownPosting(p, id, target, origin, site));
        continue;
      }
      // Too old to add: Workday lists the age ("Posted 30+ Days Ago"), so we skip its details.
      const posted = postedOnToDate(p.postedOn);
      if (options.postedAfter && posted && posted < options.postedAfter) continue;
      // Without a market filter, skip postings whose location is clearly elsewhere.
      if (!filter && p.locationsText && !/\d+ locations/i.test(p.locationsText) && !parseLocation(p.locationsText).country) continue;
      toFetch.push(p);
    }

    // Fetch details a few at a time.
    let next = 0;
    const failures: string[] = [];
    const worker = async () => {
      while (next < toFetch.length) {
        const p = toFetch[next++]!;
        try {
          const d = await getJson<DetailResponse>(fetchImpl, `${base}${p.externalPath}`, { method: "GET" });
          out.push(detailToPosting(d, target, tenant, p.externalPath));
        } catch (err) {
          failures.push(err instanceof Error ? err.message : String(err));
        }
        await sleep(PAUSE_MS);
      }
    };
    await Promise.all(Array.from({ length: DETAIL_CONCURRENCY }, worker));
    // A few failed details just mean those new jobs show up next run.
    if (failures.length > Math.max(5, toFetch.length * 0.1)) {
      throw new Error(`workday ${tenant}: ${failures.length} of ${toFetch.length} job details failed (${failures[0]})`);
    }
    return out;
  },
};

/** A posting we already store: enough to mark it as still open. */
function knownPosting(p: ListPosting, id: string, target: CrawlTarget, origin: string, site: string): NormalizedPosting {
  return {
    source: "workday",
    sourceJobId: id,
    sourceUrl: `${origin}/${site}${p.externalPath}`,
    companyName: target.companyName ?? "",
    companyDomain: target.domain ?? null,
    title: p.title,
    descriptionText: "",
    locationText: p.locationsText ?? "",
    country: null,
    city: null,
    remoteType: null,
    salary: null,
    postedAt: null,
    raw: p,
    known: true,
  };
}
