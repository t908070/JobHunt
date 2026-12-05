import type { CrawlTarget } from "@jobhunt/sources";

/**
 * Curated companies we crawl from their own career boards.
 * Being on this list is itself a trust signal (direct employer).
 * Add companies here as data; no code change needed.
 * Later this moves into the companies table with an admin page.
 */
export const TARGETS: CrawlTarget[] = [
  // Taiwan
  { source: "greenhouse", slug: "appier", companyName: "Appier", domain: "appier.com" },
  { source: "greenhouse", slug: "dcard", companyName: "Dcard", domain: "dcard.tw" },
  // US (some also hire in Taiwan)
  { source: "greenhouse", slug: "stripe", companyName: "Stripe", domain: "stripe.com" },
  { source: "greenhouse", slug: "figma", companyName: "Figma", domain: "figma.com" },
  { source: "greenhouse", slug: "discord", companyName: "Discord", domain: "discord.com" },
  { source: "greenhouse", slug: "cloudflare", companyName: "Cloudflare", domain: "cloudflare.com" },

  // Workday career sites: large employers. The first three also hire in Taiwan.
  { source: "workday", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", companyName: "NVIDIA", domain: "nvidia.com" },
  { source: "workday", url: "https://micron.wd1.myworkdayjobs.com/External", companyName: "Micron", domain: "micron.com" },
  { source: "workday", url: "https://intel.wd1.myworkdayjobs.com/External", companyName: "Intel", domain: "intel.com" },
  { source: "workday", url: "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site", companyName: "Salesforce", domain: "salesforce.com" },
  { source: "workday", url: "https://adobe.wd5.myworkdayjobs.com/external_experienced", companyName: "Adobe", domain: "adobe.com" },
];
