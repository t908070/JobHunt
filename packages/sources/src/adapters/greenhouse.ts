import type { NormalizedPosting } from "@jobhunt/shared";
import { htmlToText, parseLocation } from "../normalize";
import type { CrawlTarget, SourceAdapter } from "../types";

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  company_name?: string;
  location?: { name?: string };
  offices?: { name?: string; location?: string }[];
  content?: string;
  first_published?: string;
  updated_at?: string;
}

/**
 * Greenhouse public Job Board API: https://developers.greenhouse.io/job-board.html
 * Public and meant for this use; no key needed for reading postings.
 */
export const greenhouse: SourceAdapter = {
  source: "greenhouse",
  async fetchPostings(target: CrawlTarget, fetchImpl = fetch) {
    if (!target.slug) throw new Error("greenhouse target needs a slug");
    const res = await fetchImpl(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(target.slug)}/jobs?content=true`, {
      headers: { "user-agent": "JobHuntBot/0.1" },
    });
    if (!res.ok) throw new Error(`greenhouse ${target.slug}: HTTP ${res.status}`);
    const data = (await res.json()) as { jobs?: GreenhouseJob[] };
    return (data.jobs ?? []).map((j) => toPosting(j, target));
  },
};

export function toPosting(j: GreenhouseJob, target: CrawlTarget): NormalizedPosting {
  // Office "location" is often more specific than the job's free-text location.
  const locationText = [j.location?.name, ...(j.offices ?? []).map((o) => o.location ?? o.name)]
    .filter(Boolean)
    .join(" | ")
    .trim();
  const loc = parseLocation(locationText);
  return {
    source: "greenhouse",
    sourceJobId: String(j.id),
    sourceUrl: j.absolute_url,
    companyName: target.companyName ?? j.company_name ?? target.slug!,
    companyDomain: target.domain ?? null,
    title: j.title.trim(),
    descriptionText: htmlToText(j.content ?? ""),
    locationText,
    country: loc.country,
    city: loc.city,
    remoteType: loc.remoteType,
    salary: null,
    postedAt: j.first_published ? new Date(j.first_published) : j.updated_at ? new Date(j.updated_at) : null,
    raw: { ...j, content: undefined },
  };
}
