import { describe, expect, it } from "vitest";
import { ashbyToPosting } from "./adapters/ashby";
import { leverToPosting } from "./adapters/lever";

describe("lever", () => {
  it("maps a Taipei posting with its lists and salary", () => {
    const p = leverToPosting(
      {
        id: "abc",
        text: " Account Management Associate 客戶維運專員 (TPE) ",
        hostedUrl: "https://jobs.lever.co/acme/abc",
        createdAt: 1776309126746,
        country: "TW",
        workplaceType: "onsite",
        categories: { location: "Taipei", allLocations: ["Taipei"] },
        description: "<div>維護客戶關係</div>",
        lists: [{ text: "【工作內容】", content: "<li>經營既有客戶</li>" }],
        salaryRange: { currency: "TWD", interval: "per-month-salary", min: 40000, max: 55000 },
      },
      { source: "lever", slug: "acme", companyName: "Acme" },
    );
    expect(p).toMatchObject({
      sourceJobId: "abc",
      companyName: "Acme",
      title: "Account Management Associate 客戶維運專員 (TPE)",
      country: "TW",
      city: "Taipei",
      remoteType: "onsite",
      salary: { min: 40000, max: 55000, currency: "TWD", period: "month" },
    });
    expect(p.descriptionText).toContain("• 經營既有客戶");
  });

  it("finds a US location among several when the primary is elsewhere", () => {
    const p = leverToPosting(
      { id: "x", text: "Engineer", hostedUrl: "u", country: "GB", categories: { location: "London", allLocations: ["London", "New York, NY"] } },
      { source: "lever", slug: "acme" },
    );
    expect(p.country).toBe("US");
  });
});

describe("ashby", () => {
  it("maps structured country, workplace type and salary", () => {
    const p = ashbyToPosting(
      {
        id: "j1",
        title: " Software Engineer, Security ",
        location: "New York, NY (HQ)",
        address: { postalAddress: { addressCountry: "USA", addressLocality: "New York City" } },
        secondaryLocations: [{ location: "Remote (Canada)", address: { postalAddress: { addressCountry: "Canada" } } }],
        workplaceType: "Hybrid",
        publishedAt: "2026-04-07T17:12:35.753+00:00",
        jobUrl: "https://jobs.ashbyhq.com/acme/j1",
        descriptionHtml: "<p>Build things.</p>",
        compensation: {
          compensationTiers: [
            {
              components: [
                { compensationType: "Salary", interval: "1 YEAR", currencyCode: "USD", minValue: 211400, maxValue: 290600 },
                { compensationType: "EquityPercentage", interval: "NONE", currencyCode: null, minValue: null, maxValue: null },
              ],
            },
          ],
        },
      },
      { source: "ashby", slug: "acme", companyName: "Acme" },
    );
    expect(p).toMatchObject({
      title: "Software Engineer, Security",
      country: "US",
      city: "New York",
      remoteType: "hybrid",
      salary: { min: 211400, max: 290600, currency: "USD", period: "year" },
      descriptionText: "Build things.",
    });
  });
});
