import type { NormalizedPosting, SalaryPeriod } from "@jobhunt/shared";
import { createHash } from "node:crypto";
import { decodeEntities, htmlToText, parseLocation } from "../normalize";
import type { CrawlTarget, SourceAdapter } from "../types";

/**
 * Reads schema.org JobPosting data embedded in a career page
 * (<script type="application/ld+json">). Many company sites include it so
 * Google for Jobs can index them, which makes it a site-agnostic fallback for
 * companies without a known ATS — useful for Taiwanese company sites.
 */
export const jsonld: SourceAdapter = {
  source: "jsonld",
  async fetchPostings(target: CrawlTarget, fetchImpl = fetch) {
    if (!target.url) throw new Error("jsonld target needs a url");
    const res = await fetchImpl(target.url, { headers: { "user-agent": "JobHuntBot/0.1" } });
    if (!res.ok) throw new Error(`jsonld ${target.url}: HTTP ${res.status}`);
    return extractJobPostings(await res.text(), target);
  },
};

type Json = Record<string, unknown>;

function collect(node: unknown, out: Json[]) {
  if (Array.isArray(node)) {
    node.forEach((n) => collect(n, out));
    return;
  }
  if (!node || typeof node !== "object") return;
  const obj = node as Json;
  const type = obj["@type"];
  if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) out.push(obj);
  if (obj["@graph"]) collect(obj["@graph"], out);
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[, ]/g, "")) : NaN;
  return Number.isFinite(n) ? n : null;
};

const PERIODS: Record<string, SalaryPeriod> = { YEAR: "year", MONTH: "month", HOUR: "hour" };

export function extractJobPostings(html: string, target: CrawlTarget): NormalizedPosting[] {
  const found: Json[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    try {
      collect(JSON.parse(m[1]!.trim()), found);
    } catch {
      // Malformed JSON-LD is common; skip the block.
    }
  }

  return found.map((jp) => {
    const org = (jp.hiringOrganization ?? {}) as Json;
    const locs = ([] as unknown[]).concat(jp.jobLocation ?? []) as Json[];
    const addr = (locs[0]?.address ?? {}) as Json;
    const locationText = [str(addr.addressLocality), str(addr.addressRegion), str(addr.addressCountry)]
      .filter(Boolean)
      .join(", ");
    const remote = jp.jobLocationType === "TELECOMMUTE";
    const loc = parseLocation(remote ? `${locationText} remote` : locationText);

    const base = (jp.baseSalary ?? {}) as Json;
    const value = (base.value ?? {}) as Json;
    const min = num(value.minValue ?? value.value);
    const max = num(value.maxValue ?? value.value);
    const unit = str(value.unitText)?.toUpperCase();

    const url = str(jp.url) ?? target.url!;
    const identifier = jp.identifier as Json | string | undefined;
    const idValue = typeof identifier === "object" ? str(identifier?.value) : str(identifier);
    const title = decodeEntities(str(jp.title) ?? "");

    return {
      source: "jsonld" as const,
      // Pages without an identifier get a stable ID from URL + title.
      sourceJobId: idValue ?? createHash("sha1").update(`${url}|${title}`).digest("hex"),
      sourceUrl: url,
      companyName: target.companyName ?? str(org.name) ?? "",
      companyDomain: target.domain ?? null,
      title,
      descriptionText: htmlToText(str(jp.description) ?? ""),
      locationText,
      country: loc.country,
      city: loc.city,
      remoteType: remote ? "remote" : loc.remoteType,
      salary:
        min !== null || max !== null
          ? { min, max, currency: str(base.currency), period: (unit && PERIODS[unit]) || null }
          : null,
      postedAt: str(jp.datePosted) ? new Date(str(jp.datePosted)!) : null,
      raw: { ...jp, description: undefined },
    };
  }).filter((p) => p.title && p.companyName);
}
