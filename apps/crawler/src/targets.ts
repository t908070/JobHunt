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
  // With Taiwan offices
  { source: "greenhouse", slug: "binance", companyName: "Binance", domain: "binance.com" },
  { source: "greenhouse", slug: "ubiquiti", companyName: "Ubiquiti", domain: "ui.com" },
  { source: "greenhouse", slug: "coupang", companyName: "Coupang", domain: "coupang.com" },
  { source: "greenhouse", slug: "agoda", companyName: "Agoda", domain: "agoda.com" },
  { source: "greenhouse", slug: "okx", companyName: "OKX", domain: "okx.com" },
  { source: "greenhouse", slug: "purestorage", companyName: "Pure Storage", domain: "purestorage.com" },
  // US
  { source: "greenhouse", slug: "airbnb", companyName: "Airbnb", domain: "airbnb.com" },
  { source: "greenhouse", slug: "anthropic", companyName: "Anthropic", domain: "anthropic.com" },
  { source: "greenhouse", slug: "databricks", companyName: "Databricks", domain: "databricks.com" },
  { source: "greenhouse", slug: "coinbase", companyName: "Coinbase", domain: "coinbase.com" },
  { source: "greenhouse", slug: "robinhood", companyName: "Robinhood", domain: "robinhood.com" },
  { source: "greenhouse", slug: "reddit", companyName: "Reddit", domain: "reddit.com" },
  { source: "greenhouse", slug: "pinterest", companyName: "Pinterest", domain: "pinterest.com" },
  { source: "greenhouse", slug: "lyft", companyName: "Lyft", domain: "lyft.com" },
  { source: "greenhouse", slug: "datadog", companyName: "Datadog", domain: "datadoghq.com" },
  { source: "greenhouse", slug: "mongodb", companyName: "MongoDB", domain: "mongodb.com" },
  { source: "greenhouse", slug: "gitlab", companyName: "GitLab", domain: "gitlab.com" },
  { source: "greenhouse", slug: "roblox", companyName: "Roblox", domain: "roblox.com" },
  { source: "greenhouse", slug: "samsara", companyName: "Samsara", domain: "samsara.com" },
  { source: "greenhouse", slug: "scaleai", companyName: "Scale AI", domain: "scale.com" },
  { source: "greenhouse", slug: "vercel", companyName: "Vercel", domain: "vercel.com" },
  { source: "greenhouse", slug: "brex", companyName: "Brex", domain: "brex.com" },
  { source: "greenhouse", slug: "affirm", companyName: "Affirm", domain: "affirm.com" },
  { source: "greenhouse", slug: "asana", companyName: "Asana", domain: "asana.com" },
  { source: "greenhouse", slug: "dropbox", companyName: "Dropbox", domain: "dropbox.com" },
  { source: "greenhouse", slug: "duolingo", companyName: "Duolingo", domain: "duolingo.com" },
  { source: "greenhouse", slug: "instacart", companyName: "Instacart", domain: "instacart.com" },
  { source: "greenhouse", slug: "twitch", companyName: "Twitch", domain: "twitch.tv" },
  { source: "greenhouse", slug: "okta", companyName: "Okta", domain: "okta.com" },
  { source: "greenhouse", slug: "elastic", companyName: "Elastic", domain: "elastic.co" },
  { source: "greenhouse", slug: "twilio", companyName: "Twilio", domain: "twilio.com" },
  { source: "greenhouse", slug: "chime", companyName: "Chime", domain: "chime.com" },
  { source: "greenhouse", slug: "gusto", companyName: "Gusto", domain: "gusto.com" },
  { source: "greenhouse", slug: "toast", companyName: "Toast", domain: "toasttab.com" },

  // Lever (public Postings API). Pinkoi, Lalamove and Crypto.com hire in Taiwan.
  { source: "lever", slug: "pinkoi", companyName: "Pinkoi", domain: "pinkoi.com" },
  { source: "lever", slug: "lalamove", companyName: "Lalamove", domain: "lalamove.com" },
  { source: "lever", slug: "crypto", companyName: "Crypto.com", domain: "crypto.com" },
  { source: "lever", slug: "palantir", companyName: "Palantir", domain: "palantir.com" },
  { source: "lever", slug: "spotify", companyName: "Spotify", domain: "spotify.com" },

  // Ashby (public Job Posting API): many AI and fintech startups.
  { source: "ashby", slug: "openai", companyName: "OpenAI", domain: "openai.com" },
  { source: "ashby", slug: "notion", companyName: "Notion", domain: "notion.so" },
  { source: "ashby", slug: "ramp", companyName: "Ramp", domain: "ramp.com" },
  { source: "ashby", slug: "linear", companyName: "Linear", domain: "linear.app" },
  { source: "ashby", slug: "supabase", companyName: "Supabase", domain: "supabase.com" },
  { source: "ashby", slug: "perplexity", companyName: "Perplexity", domain: "perplexity.ai" },
  { source: "ashby", slug: "cohere", companyName: "Cohere", domain: "cohere.com" },
  { source: "ashby", slug: "elevenlabs", companyName: "ElevenLabs", domain: "elevenlabs.io" },
  { source: "ashby", slug: "harvey", companyName: "Harvey", domain: "harvey.ai" },
  { source: "ashby", slug: "snowflake", companyName: "Snowflake", domain: "snowflake.com" },
  { source: "ashby", slug: "vanta", companyName: "Vanta", domain: "vanta.com" },
  { source: "ashby", slug: "replit", companyName: "Replit", domain: "replit.com" },
  { source: "ashby", slug: "plaid", companyName: "Plaid", domain: "plaid.com" },
  { source: "ashby", slug: "airwallex", companyName: "Airwallex", domain: "airwallex.com" },
  { source: "ashby", slug: "1password", companyName: "1Password", domain: "1password.com" },
  { source: "ashby", slug: "posthog", companyName: "PostHog", domain: "posthog.com" },

  // Workday career sites: large employers. The first three also hire in Taiwan.
  { source: "workday", url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", companyName: "NVIDIA", domain: "nvidia.com" },
  { source: "workday", url: "https://micron.wd1.myworkdayjobs.com/External", companyName: "Micron", domain: "micron.com" },
  { source: "workday", url: "https://intel.wd1.myworkdayjobs.com/External", companyName: "Intel", domain: "intel.com" },
  { source: "workday", url: "https://salesforce.wd12.myworkdayjobs.com/External_Career_Site", companyName: "Salesforce", domain: "salesforce.com" },
  { source: "workday", url: "https://adobe.wd5.myworkdayjobs.com/external_experienced", companyName: "Adobe", domain: "adobe.com" },
];
