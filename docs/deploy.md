# Deploying

Production runs on three free tiers:

| Part | Service | Notes |
| --- | --- | --- |
| Web app | Vercel (Hobby) | Hobby is for non-commercial use; move to Pro before launching commercially. |
| Database + resume files | Supabase, Tokyo region | Free: 500 MB database (we use ~70 MB), 1 GB storage. Projects pause after a week without activity; the daily crawl keeps it active. |
| Daily crawl | GitHub Actions | `.github/workflows/daily-crawl.yml`, 16:00 Taiwan time, plus a manual "Run workflow" button. |

## 1. Supabase

1. Create a project at supabase.com. Region: **Northeast Asia (Tokyo)**. Save the database password somewhere safe.
2. **Connect** button (top of the project) → **Connection string** → copy two URIs and put the password in each:
   - **Transaction pooler** (port **6543**): for Vercel.
   - **Session pooler** (port **5432**): for migrations and the crawler.
   Don't use the "Direct connection": it is IPv6-only, which GitHub Actions can't reach.
3. **Project Settings → API**: copy the **Project URL** and the **service_role** key (secret: server-side only).

The `uploads` storage bucket is created automatically, private, on the first resume upload.

## 2. Create the tables and load jobs (GitHub Actions)

1. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `DATABASE_URL` = the **session pooler** URI (port 5432).
2. **Actions** tab → **Daily crawl** → **Run workflow**. It applies all migrations, then crawls every company and adds jobs published in the last 10 days. From then on it runs every day at 16:00 Taiwan time: it adds new jobs, keeps the ones still listed open, and closes the ones that were taken down. Set `CRAWL_MAX_AGE_DAYS` to change the 10-day window.

To run migrations from your own machine instead: `DATABASE_URL='<session pooler URI>' pnpm db:migrate`.

## 3. Vercel

1. vercel.com → sign in with GitHub → **Add New → Project** → import the JobHunt repo.
2. **Root Directory**: `apps/web` (Vercel detects Next.js and the pnpm workspace).
3. **Environment Variables**:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | Supabase **transaction pooler** URI (port 6543) |
   | `BETTER_AUTH_SECRET` | a new random value: `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | the production URL, e.g. `https://jobhunt-xxx.vercel.app` (set after the first deploy, then redeploy) |
   | `SUPABASE_URL` | Supabase Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |
   | `RESUME_PARSER` | `rules` |
   | `ENABLE_EXPERIMENTAL_COREPACK` | `1` (makes Vercel use the pnpm version in package.json) |

   Optional: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` for Google sign-in (add `https://<domain>/api/auth/callback/google` as a redirect URI in Google Cloud).
4. **Deploy**. Every push to `main` deploys again; other branches get preview URLs.

To keep the test site private: Vercel project → **Settings → Deployment Protection** → turn on **Vercel Authentication** for production too (only your Vercel account can open it).

## Checks after deploying

- `/zh-TW/jobs` lists jobs (if empty, the crawl in step 2 hasn't finished).
- Sign up, upload a resume on the profile page, save.
- Supabase → **Storage → uploads** shows the file; **Table editor → users** shows the account.
