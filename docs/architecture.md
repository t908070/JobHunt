# Architecture and decisions

## Markets
Taiwan and the US. Mainland China is deferred: operating there needs ICP licensing and local hosting, PIPL applies, the Claude API isn't offered there, and Gmail is blocked. `Country` is a union type, so adding a market is a type change plus adapters.

## Stack
| Layer | Now | Later on AWS |
|---|---|---|
| Web + API | Next.js on Vercel | Amplify / ECS (or stay on Vercel) |
| Database | Postgres (Supabase, Tokyo region) | RDS / Aurora Postgres |
| Files | Supabase Storage | S3 |
| Background jobs | Inngest (Phase 1) | SQS + EventBridge |
| Python worker | Docker on Railway | ECS Fargate |

Everything is plain Postgres plus Docker containers, so moving off managed services doesn't need a rewrite.

## Job data
Sources, in order of preference:
1. Public ATS job board APIs (Greenhouse now; Lever, Ashby, Workday next). Public and meant for this use.
2. schema.org `JobPosting` JSON-LD on company career pages. Works for any site that supports Google for Jobs, including many Taiwanese ones.
3. (Phase 1) Playwright plus Claude extraction for career pages with neither.

We don't scrape LinkedIn, Indeed, 104 or similar boards (terms of service). Partnerships come later.

We respect robots.txt, crawl each company at most once or twice a day, show a summary and link out to apply (descriptions are copyrighted), and strip personal contact details from postings.

## Reposts (the "I already applied, why is it back?" problem)
- `jobs` is the canonical job; `job_postings` are the times we saw it, one row per source ID.
- A new posting is matched to an existing job by:
  1. the same source and source ID, then
  2. `fingerprint` = sha256(normalized company | normalized title | country | city), then
  3. a fuzzy match: same company, same known city, the same seniority, title trigram similarity ≥ 0.85, and description SimHash distance ≤ 3.
- Per-user state (`user_job_states`, `applications`) points at the canonical job, so a repost of an applied or hidden job stays out of results.
- Calibrated on real boards (Stripe, Cloudflare). Description similarity alone merged different roles, because companies reuse their intro and benefits text across roles. A looser title rule (0.6) merged different territories and levels. **Hiding a real job is worse than showing a duplicate**, so the rule stays conservative.

## Spam and staffing companies
- `companies.company_type`: direct_employer / staffing_agency / training_placement / unknown.
- `trust_score` 0–100, with the reasons stored in `trust_signals`. Signals: on our curated ATS list (+40), staffing or training-placement wording in descriptions (−10 / −15 per kind), user reports (`company_reports`, Phase 1), and template postings (non-curated companies only).
- Search hides staffing and training companies, and anything under trust 30, unless the user ticks "show staffing listings". Users can also block a company.
- `verified` means a person checked the company; heuristics never override a verified type.
- Results interleave companies (each company's newest 3, then the next 3...), so no company fills a page even when shown.
- We classify the *kind* of company. We don't label specific companies "fake" automatically.

## Resumes and Skills (Phase 3)
- The source of truth is editable text (Markdown or JSON Resume) with versions (`resume_versions`). PDF is an export. This is what lets the AI edit and show diffs.
- `skills` stores each third-party skill pinned to a commit, with its license and attribution and a review status. Nothing runs unless it's approved.
- Prompt-only skills (e.g. hiring-panel, MIT) run as parallel Claude API calls from our worker. Skills that run code go to Claude Managed Agents (per-session container).
- `skill_runs` records tokens and cost for per-user quotas.

## Email tracking (Phase 2)
- Gmail OAuth (`gmail.readonly`), with the user's consent. This is a Google *restricted* scope: a public launch needs Google's verification and an annual CASA security assessment. Until then, use it in testing mode (up to 100 test users) or offer a forwarding address.
- `email_events` keeps the sender, subject, a short snippet and the classification, not full bodies. A rejection, interview or offer email moves the matching application.
- Tokens are encrypted in `connected_accounts`.

## Sign-in and language
- Better Auth on our own Postgres (`users`, `sessions`, `accounts`, `verifications`). Email + password now; Google sign-in turns on when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are set.
- Language for a URL without one ("/", "/jobs"): the `NEXT_LOCALE` cookie, then the visitor's country (Vercel/Cloudflare header: Taiwan → 繁中, US → English), then the browser's Accept-Language.
- An account's language (`users.locale`) is set at sign-up to the language the person was browsing in, and updated by the language switcher. Every sign-in goes through `/api/after-sign-in`, which switches to it and sets the cookie.
- A URL that already has a language (`/en/jobs`) is always respected, so shared links work.
