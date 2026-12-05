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
];
