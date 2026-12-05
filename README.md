# JobHunt

A job platform for Taiwan and the US. Jobs come straight from company career systems; reposts are merged and staffing/training-placement listings are hidden by default.

## Quick start (local)

Requires Node 22+, pnpm, and PostgreSQL 16 with `pg_trgm` (Homebrew `postgresql@16` works).

```bash
pnpm install
createdb jobhunt                 # once
cp .env.example .env             # then set BETTER_AUTH_SECRET: openssl rand -base64 32
pnpm db:migrate                  # create tables
pnpm crawl                       # fetch jobs from the curated companies
pnpm dev                         # http://localhost:3000
```

Other commands: `pnpm test`, `pnpm typecheck`, `pnpm db:generate` (after changing the schema), `pnpm db:studio` (browse data), `pnpm crawl appier` (one company).

## Layout

```
apps/
  web/        Next.js site (zh-TW / en), job search
  crawler/    Fetches curated companies, merges reposts, scores companies
  worker/     Python (Phase 1+): resume parsing, Playwright crawling
packages/
  db/         Drizzle schema + migrations (the single source of truth for data)
  sources/    Source adapters (Greenhouse, JSON-LD), normalization, repost detection, trust scoring
  agent/      Skill Runner interface (Phase 3)
  shared/     Shared types: Country, Locale, Currency, ...
docs/
  architecture.md   Decisions and why
```

Add a company: one line in `apps/crawler/src/targets.ts`. Add an ATS or region: one adapter in `packages/sources/src/adapters/`.
