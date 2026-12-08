import type { Country, RemoteType } from "@jobhunt/shared";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML (possibly entity-escaped, as Greenhouse returns it) to readable plain text. */
export function htmlToText(html: string): string {
  let s = html;
  // Greenhouse double-escapes: the HTML itself arrives as &lt;p&gt;...
  if (/&lt;\/?[a-z]/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(s)
    .replace(/[ \t ]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

const COMPANY_SUFFIXES = [
  "股份有限公司",
  "有限公司",
  "台灣分公司",
  "臺灣分公司",
  "分公司",
  "incorporated",
  "corporation",
  "company",
  "limited",
  "inc",
  "llc",
  "ltd",
  "corp",
  "co",
  "plc",
  "gmbh",
  "pte",
];

/** "Appier Inc." / "沛星互動科技股份有限公司" → comparable keys. */
export function normalizeCompanyName(name: string): string {
  let s = name.normalize("NFKC").toLowerCase().trim();
  s = s.replace(/[.,()（）'"’]/g, " ").replace(/\s+/g, " ").trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const suf of COMPANY_SUFFIXES) {
      const isCjk = /[一-鿿]/.test(suf);
      const re = isCjk ? new RegExp(`${suf}$`) : new RegExp(`(^|\\s)${suf}$`);
      if (re.test(s) && s.replace(re, "").trim().length > 0) {
        s = s.replace(re, "").trim();
        changed = true;
      }
    }
  }
  return s;
}

/**
 * Removes noise that changes between reposts but not the role itself:
 * requisition IDs, work-mode tags, trailing locations.
 * Seniority ("Senior", "II") is kept: a Senior and a Junior role are different jobs.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\b(req|job|id)[\s#:-]*\d+\b/g, " ")
    .replace(/#\s*\d+/g, " ")
    .replace(/[([【].*?(remote|hybrid|onsite|on-site|遠端|混合).*?[)\]】]/g, " ")
    .replace(/\s[-–|]\s*(remote|hybrid|onsite|on-site|遠端).*$/g, " ")
    .replace(/[^\p{L}\p{N}+#./ ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const TW_PLACES: [RegExp, string][] = [
  [/taipei|台北|臺北/i, "Taipei"],
  [/new taipei|新北/i, "New Taipei"],
  [/hsinchu|新竹|竹北/i, "Hsinchu"],
  [/taichung|台中|臺中/i, "Taichung"],
  [/tainan|台南|臺南/i, "Tainan"],
  [/kaohsiung|高雄/i, "Kaohsiung"],
  [/taoyuan|桃園/i, "Taoyuan"],
];

const US_STATES =
  "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC";
const US_RE = new RegExp(`united states|\\busa?\\b|, ?(${US_STATES})\\b|\\bremote[- ,(]*us\\b`, "i");
const US_CITY_RE =
  /san francisco|new york|seattle|austin|boston|chicago|los angeles|mountain view|sunnyvale|palo alto|menlo park|denver|atlanta/i;

const US_CITY_ABBR: Record<string, string> = {
  NYC: "New York",
  NY: "New York",
  SF: "San Francisco",
  SEA: "Seattle",
  CHI: "Chicago",
  LA: "Los Angeles",
  ATL: "Atlanta",
  DC: "Washington",
};
const US_ABBR_RE = /^(NYC|SF|SEA|CHI)\b/;

/** Segments that describe how you work, not where. */
const WORK_MODE_RE = /^(remote|hybrid|distributed|onsite|on-site|in-office|office|anywhere|united states|usa?|us)\b/i;

const COUNTRY_NAMES: Record<string, Country> = {
  "united states": "US",
  "united states of america": "US",
  usa: "US",
  us: "US",
  taiwan: "TW",
  "taiwan, province of china": "TW",
  "republic of china": "TW",
  台灣: "TW",
  臺灣: "TW",
};

/** "United States of America" / "USA" / "Taiwan" → a market we serve; anything else → null. */
export function countryFromName(name: string | null | undefined): Country | null {
  return COUNTRY_NAMES[(name ?? "").trim().toLowerCase()] ?? null;
}

/** Best-effort location parse. Returns null country for markets we don't serve. */
export function parseLocation(text: string): { country: Country | null; city: string | null; remoteType: RemoteType | null } {
  const t = text || "";
  let remoteType: RemoteType | null = null;
  if (/hybrid|混合/i.test(t)) remoteType = "hybrid";
  else if (/remote|遠端|anywhere/i.test(t)) remoteType = "remote";

  if (/taiwan|台灣|臺灣/i.test(t) || TW_PLACES.some(([re]) => re.test(t))) {
    // Check "New Taipei" before "Taipei".
    const ordered = [...TW_PLACES].sort((a, b) => b[1].length - a[1].length);
    const city = ordered.find(([re]) => re.test(t))?.[1] ?? null;
    return { country: "TW", city, remoteType };
  }
  if (US_RE.test(t) || US_CITY_RE.test(t) || US_ABBR_RE.test(t)) {
    const segments = t.split(/[,;|/]/).map((x) => x.trim()).filter(Boolean);
    // Several cities listed ("SEA, SF, NYC"): it's a multi-location job, no single city.
    const cityLike = segments.filter((x) => !WORK_MODE_RE.test(x) && !/^[A-Z]{2}$/.test(x) && !US_RE.test(x) && !/^n\/?a$/i.test(x));
    const abbr = segments.map((x) => US_CITY_ABBR[x.toUpperCase()]).find(Boolean);
    if (cityLike.length > 1 && cityLike.every((x) => US_CITY_ABBR[x.toUpperCase()] || x.length <= 4)) {
      return { country: "US", city: null, remoteType };
    }
    if (abbr) return { country: "US", city: abbr, remoteType };
    const known = t.match(US_CITY_RE)?.[0];
    const city = known
      ? known.replace(/\b\w/g, (c) => c.toUpperCase())
      : (t
          .split(/[,;|/]/)
          .map((x) => x.trim())
          .find((x) => x && x.length > 1 && !WORK_MODE_RE.test(x) && !/^[A-Z]{2}$/.test(x) && !US_RE.test(x) && !/^n\/?a$/i.test(x)) ?? null);
    return { country: "US", city, remoteType };
  }
  return { country: null, city: null, remoteType };
}
