import { describe, expect, it } from "vitest";
import { marketFilter, parseWorkdayUrl, workday, workdayJobId } from "./adapters/workday";
import { parseLocation } from "./normalize";

describe("workday helpers", () => {
  it("parses career site URLs", () => {
    expect(parseWorkdayUrl("https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite")).toEqual({
      origin: "https://nvidia.wd5.myworkdayjobs.com",
      tenant: "nvidia",
      site: "NVIDIAExternalCareerSite",
    });
    expect(parseWorkdayUrl("https://adobe.wd5.myworkdayjobs.com/en-US/external_experienced/").site).toBe("external_experienced");
    expect(() => parseWorkdayUrl("https://example.com/jobs")).toThrow();
  });

  it("builds stable IDs per tenant", () => {
    expect(workdayJobId("nvidia", "/job/Taiwan-Hsinchu/Engineer_JR123")).toBe("nvidia:Engineer_JR123");
  });

  it("finds a country facet whatever it is called", () => {
    const facets = [
      { facetParameter: "jobFamilyGroup", values: [{ descriptor: "Engineering", id: "e" }] },
      {
        facetParameter: "locationMainGroup",
        values: [
          {
            facetParameter: "locationHierarchy1",
            values: [
              { descriptor: "Taiwan", id: "tw" },
              { descriptor: "United States", id: "us" },
              { descriptor: "Israel", id: "il" },
            ],
          },
        ],
      },
    ];
    expect(marketFilter(facets)).toEqual({ locationHierarchy1: ["tw", "us"] });
    expect(
      marketFilter([{ facetParameter: "Location_Country", values: [{ descriptor: "United States of America", id: "usa" }] }]),
    ).toEqual({ Location_Country: ["usa"] });
  });

  it("falls back to a location facet of places", () => {
    const facets = [
      {
        facetParameter: "locations",
        values: [
          { descriptor: "Austin, TX", id: "a" },
          { descriptor: "Taichung - Fab 16, Taiwan", id: "t" },
          { descriptor: "Bengaluru, India", id: "b" },
        ],
      },
    ];
    expect(marketFilter(facets)).toEqual({ locations: ["a", "t"] });
    expect(marketFilter([{ facetParameter: "timeType", values: [{ descriptor: "Full time", id: "f" }] }])).toBeNull();
  });

  it("reads Workday location formats", () => {
    expect(parseLocation("Taiwan, Hsinchu")).toMatchObject({ country: "TW", city: "Hsinchu" });
    expect(parseLocation("US, CA, Santa Clara").country).toBe("US");
    expect(parseLocation("Austin, TX").country).toBe("US");
  });
});

describe("workday adapter", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const html = () => new Response("<!DOCTYPE html>", { status: 200, headers: { "content-type": "text/html" } });

  const detail = (path: string, title: string, location: string, alpha2: string) => ({
    jobPostingInfo: {
      id: path,
      title,
      jobDescription: "<p>Build <b>chips</b>.</p>",
      location,
      startDate: "2026-11-24",
      externalUrl: `https://acme.wd1.myworkdayjobs.com/External${path}`,
      jobRequisitionLocation: { descriptor: location, country: { alpha2Code: alpha2 } },
    },
    hiringOrganization: { name: "TW07 Acme Legal Entity" },
  });

  it("filters to US/TW, pages, retries HTML answers, and skips details of known jobs", async () => {
    const calls: string[] = [];
    let flaky = true;
    const postings = [
      { title: "Engineer", externalPath: "/job/Taiwan-Hsinchu/Engineer_R1", locationsText: "Taiwan, Hsinchu" },
      { title: "Designer", externalPath: "/job/US-CA-Santa-Clara/Designer_R2", locationsText: "US, CA, Santa Clara" },
      // Known jobs filling the rest of the first page (Workday pages hold 20).
      ...Array.from({ length: 18 }, (_, i) => ({ title: `Known ${i}`, externalPath: `/job/US/Known_K${i}`, locationsText: "US" })),
      { title: "Old Job", externalPath: "/job/US-TX-Austin/Old-Job_R3", locationsText: "US, TX, Austin" },
    ];
    const known = new Set(["acme:Old-Job_R3", ...Array.from({ length: 18 }, (_, i) => `acme:Known_K${i}`)]);
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method} ${url.replace("https://acme.wd1.myworkdayjobs.com/wday/cxs/acme/External", "")}`);
      if (url.endsWith("/jobs")) {
        const body = JSON.parse(String(init!.body));
        if (!Object.keys(body.appliedFacets).length) {
          return json({
            total: 99,
            jobPostings: [],
            facets: [{ facetParameter: "Location_Country", values: [{ descriptor: "Taiwan", id: "tw" }, { descriptor: "United States of America", id: "us" }] }],
          });
        }
        expect(body.appliedFacets).toEqual({ Location_Country: ["tw", "us"] });
        if (body.offset === 0) return json({ total: 21, jobPostings: postings.slice(0, 20) });
        expect(body.offset).toBe(20);
        return json({ total: 0, jobPostings: postings.slice(20) });
      }
      if (url.includes("Engineer_R1")) {
        if (flaky) {
          flaky = false;
          return html();
        }
        return json(detail("/job/Taiwan-Hsinchu/Engineer_R1", "Engineer", "Taiwan, Hsinchu", "TW"));
      }
      if (url.includes("Designer_R2")) return json(detail("/job/US-CA-Santa-Clara/Designer_R2", "Designer", "US, CA, Santa Clara", "US"));
      throw new Error(`unexpected ${url}`);
    }) as typeof fetch;

    const out = await workday.fetchPostings(
      { source: "workday", url: "https://acme.wd1.myworkdayjobs.com/External", companyName: "Acme" },
      fetchImpl,
      { knownIds: known },
    );

    const byId = Object.fromEntries(out.map((p) => [p.sourceJobId, p]));
    expect(out).toHaveLength(21);
    expect(byId["acme:Engineer_R1"]).toMatchObject({
      companyName: "Acme",
      title: "Engineer",
      country: "TW",
      city: "Hsinchu",
      descriptionText: "Build chips.",
      sourceUrl: "https://acme.wd1.myworkdayjobs.com/External/job/Taiwan-Hsinchu/Engineer_R1",
    });
    expect(byId["acme:Designer_R2"]).toMatchObject({ country: "US" });
    expect(byId["acme:Old-Job_R3"]).toMatchObject({ known: true });
    // Details only for the two new jobs (one retried after an HTML answer).
    expect(calls.filter((c) => c.startsWith("GET")).length).toBe(3);
  }, 20_000);

  it("fails instead of returning a cut-off listing", async () => {
    const fetchImpl = (async (_: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init!.body));
      return json(body.offset === 0 ? { total: 100, jobPostings: [{ title: "A", externalPath: "/job/x/A_1" }], facets: [] } : { total: 0, jobPostings: [] });
    }) as typeof fetch;
    await expect(workday.fetchPostings({ source: "workday", url: "https://acme.wd1.myworkdayjobs.com/External" }, fetchImpl)).rejects.toThrow(
      /listed 1 of 100/,
    );
  });
});
