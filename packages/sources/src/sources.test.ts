import { describe, expect, it } from "vitest";
import {
  classifyCompany,
  extractJobPostings,
  hammingDistance,
  isLikelyRepost,
  jobFingerprint,
  NEAR_DUPLICATE_BITS,
  normalizeCompanyName,
  normalizeTitle,
  parseLocation,
  simhash,
  TRUST_THRESHOLD,
} from "./index";
import { toPosting } from "./adapters/greenhouse";

const DESC = `We are looking for a backend engineer to build our payments platform.
You will design APIs, own services in production, and work with product and data teams.
Requirements: 3+ years of experience with Go or Java, distributed systems, and SQL databases.`;

describe("normalization", () => {
  it("merges legal-name variants", () => {
    expect(normalizeCompanyName("Appier Inc.")).toBe("appier");
    expect(normalizeCompanyName("APPIER, INC")).toBe("appier");
    expect(normalizeCompanyName("沛星互動科技股份有限公司")).toBe("沛星互動科技");
    expect(normalizeCompanyName("Foo Co., Ltd.")).toBe("foo");
  });

  it("strips repost noise from titles but keeps seniority", () => {
    expect(normalizeTitle("Senior Backend Engineer (Remote) - Req #4821")).toBe("senior backend engineer");
    expect(normalizeTitle("Senior Backend Engineer")).toBe("senior backend engineer");
    expect(normalizeTitle("Junior Backend Engineer")).not.toBe(normalizeTitle("Senior Backend Engineer"));
  });

  it("parses Taiwan and US locations", () => {
    expect(parseLocation("Taipei, Taiwan")).toMatchObject({ country: "TW", city: "Taipei" });
    expect(parseLocation("新北市板橋區")).toMatchObject({ country: "TW", city: "New Taipei" });
    expect(parseLocation("San Francisco, CA")).toMatchObject({ country: "US", city: "San Francisco" });
    expect(parseLocation("Remote - US")).toMatchObject({ country: "US", remoteType: "remote" });
    expect(parseLocation("London, UK").country).toBeNull();
    expect(parseLocation("Hybrid | Austin, TX").city).toBe("Austin");
    expect(parseLocation("Distributed; Remote US").city).toBeNull();
    expect(parseLocation("NYC | US").city).toBe("New York");
    expect(parseLocation("SEA, SF, NYC | US").city).toBeNull();
    expect(parseLocation("N/A | US")).toMatchObject({ country: "US", city: null });
  });
});

describe("repost detection", () => {
  it("gives a repost with a new ID and a noisy title the same fingerprint", () => {
    const a = jobFingerprint({ normalizedCompany: "acme", normalizedTitle: normalizeTitle("Backend Engineer"), country: "TW", city: "Taipei" });
    const b = jobFingerprint({ normalizedCompany: "acme", normalizedTitle: normalizeTitle("Backend Engineer (Hybrid) #9912"), country: "TW", city: "Taipei" });
    expect(a).toBe(b);
  });

  it("treats lightly edited descriptions as near-duplicates and different roles as different", () => {
    const edited = DESC.replace("3+ years", "4+ years") + "\nApply by December.";
    const other = `Join our design team as a product designer. You will run user research,
create prototypes in Figma, and partner with engineers to ship polished consumer features.`;
    expect(hammingDistance(simhash(DESC), simhash(edited))).toBeLessThanOrEqual(NEAR_DUPLICATE_BITS + 5);
    expect(hammingDistance(simhash(DESC), simhash(DESC))).toBe(0);
    expect(hammingDistance(simhash(DESC), simhash(other))).toBeGreaterThan(NEAR_DUPLICATE_BITS);
  });

  it("does not merge different roles that share company boilerplate", () => {
    const boiler = DESC.repeat(3);
    const a = { normalizedTitle: "account executive enterprise", country: "US", city: "New York", simhash: simhash(boiler + "Enterprise") };
    const b = { normalizedTitle: "solutions architect", country: "US", city: "New York", simhash: simhash(boiler + "Architect") };
    expect(isLikelyRepost(a, b)).toBe(false);
    const repost = { ...a, normalizedTitle: "account executive enterprises", simhash: simhash(boiler + "Enterprise") };
    expect(isLikelyRepost(a, repost)).toBe(true);
    expect(isLikelyRepost(a, { ...repost, city: "Austin" })).toBe(false);
  });

  it("keeps apart real cases that a loose rule merged (from a Cloudflare/Stripe crawl)", () => {
    const sh = simhash(DESC);
    const mk = (title: string, city: string | null = "San Francisco") => ({ normalizedTitle: normalizeTitle(title), country: "US", city, simhash: sh });
    expect(isLikelyRepost(mk("Customer Engineer AI/ Start Up's"), mk("Senior Customer Engineer AI/ Start Up's"))).toBe(false);
    expect(isLikelyRepost(mk("Senior Territory Account Executive (Pittsburgh)", null), mk("Senior Territory Account Executive (Atlanta)", null))).toBe(false);
    expect(isLikelyRepost(mk("BDR, LATAM Portuguese Speaking"), mk("BDR, LATAM Spanish Speaking"))).toBe(false);
    expect(isLikelyRepost(mk("Account Executive, AI Sales"), mk("Account Executive, AI Sales "))).toBe(true);
  });

  it("works on Chinese descriptions", () => {
    const zh = "我們正在尋找後端工程師，負責設計與維護金流平台的服務與資料庫，需要三年以上相關經驗。";
    expect(hammingDistance(simhash(zh), simhash(zh + "歡迎投遞。"))).toBeLessThan(hammingDistance(simhash(zh), simhash(DESC)));
  });
});

describe("company trust", () => {
  it("rates a curated company on its own ATS as a trusted direct employer", () => {
    const r = classifyCompany({ fromCuratedAts: true, descriptions: [DESC] });
    expect(r.companyType).toBe("direct_employer");
    expect(r.trustScore).toBeGreaterThan(TRUST_THRESHOLD);
  });

  it("flags training-and-placement style postings and drops them below the threshold", () => {
    const spam = `We provide free training program and placement with our clients.
OPT, CPT and STEM OPT candidates welcome. Our bench marketing team will market your profile.`;
    const r = classifyCompany({ fromCuratedAts: false, descriptions: [spam, spam, spam] });
    expect(r.companyType).toBe("training_placement");
    expect(r.trustScore).toBeLessThan(TRUST_THRESHOLD);
    expect(r.signals.length).toBeGreaterThan(0);
  });

  it("never overrides a type a person verified", () => {
    const r = classifyCompany({ verifiedType: "direct_employer", fromCuratedAts: false, descriptions: ["Hiring on behalf of our client. C2C ok."] });
    expect(r.companyType).toBe("direct_employer");
  });
});

describe("adapters", () => {
  it("maps a Greenhouse job, decoding its escaped HTML", () => {
    const p = toPosting(
      {
        id: 1,
        title: "AI Product Manager",
        absolute_url: "https://job-boards.greenhouse.io/dcard/jobs/1",
        company_name: "Dcard",
        location: { name: "Taipei, Taiwan " },
        content: "&lt;p&gt;Build &amp;amp; ship&lt;/p&gt;&lt;ul&gt;&lt;li&gt;AI&lt;/li&gt;&lt;/ul&gt;",
        first_published: "2026-11-06T01:03:28-05:00",
      },
      { source: "greenhouse", slug: "dcard" },
    );
    expect(p).toMatchObject({ companyName: "Dcard", country: "TW", city: "Taipei", sourceJobId: "1" });
    expect(p.descriptionText).toBe("Build & ship\n• AI");
  });

  it("extracts schema.org JobPosting from a career page", () => {
    const html = `<html><head><script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},
      {"@type":"JobPosting","title":"後端工程師","description":"<p>負責 API 開發</p>",
       "identifier":{"@type":"PropertyValue","value":"BE-01"},
       "datePosted":"2026-11-01","hiringOrganization":{"@type":"Organization","name":"範例科技股份有限公司"},
       "jobLocation":{"@type":"Place","address":{"addressLocality":"台北市","addressCountry":"TW"}},
       "baseSalary":{"@type":"MonetaryAmount","currency":"TWD","value":{"@type":"QuantitativeValue","minValue":60000,"maxValue":90000,"unitText":"MONTH"}}}]}
    </script></head></html>`;
    const [p] = extractJobPostings(html, { source: "jsonld", url: "https://example.com/careers" });
    expect(p).toMatchObject({
      title: "後端工程師",
      companyName: "範例科技股份有限公司",
      sourceJobId: "BE-01",
      country: "TW",
      city: "Taipei",
      salary: { min: 60000, max: 90000, currency: "TWD", period: "month" },
    });
  });
});
