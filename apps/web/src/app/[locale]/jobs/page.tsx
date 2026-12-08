import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/auth";
import { JobFilters } from "@/components/job-filters";
import { FILTER_KEYS, JOB_SORTS, type FilterName, type FilterSelection, type JobSort } from "@/lib/job-filter-keys";
import { filterCounts, searchJobs, type JobListItem } from "@/lib/jobs";
import { blockCompany, hideJob, markApplied } from "./actions";
import {
  COUNTRIES,
  JOB_FUNCTIONS,
  METROS,
  REMOTE_TYPES,
  SENIORITY_LEVELS,
  type Country,
  type JobFunction,
  type Metro,
  type RemoteType,
  type Seniority,
} from "@jobhunt/shared";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
/** "a,b" → the known values among a and b. */
const many = <T extends string>(v: string | string[] | undefined, allowed: readonly T[]) =>
  [...new Set((one(v) ?? "").split(","))].filter((x): x is T => allowed.includes(x as T));

export default async function JobsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const q = one(sp.q) ?? "";
  const countryParam = one(sp.country);
  const country = COUNTRIES.includes(countryParam as Country) ? (countryParam as Country) : undefined;
  const includeAgencies = one(sp.agencies) === "1";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const functions = many<JobFunction>(sp[FILTER_KEYS.functions], JOB_FUNCTIONS);
  const levels = many<Seniority>(sp[FILTER_KEYS.levels], SENIORITY_LEVELS);
  // Areas outside the chosen country are dropped.
  const metros = many<Metro>(sp[FILTER_KEYS.metros], Object.keys(METROS) as Metro[]).filter((m) => !country || METROS[m].country === country);
  const remote = many<RemoteType>(sp[FILTER_KEYS.remote], REMOTE_TYPES);
  const selected: FilterSelection = { functions, levels, metros, remote };
  const sortParam = one(sp.sort);
  const sort: JobSort = JOB_SORTS.includes(sortParam as JobSort) ? (sortParam as JobSort) : "relevant";

  const t = await getTranslations("jobs");
  const session = await getSession();
  const signedIn = Boolean(session);
  // Signed in: jobs you applied to or hid (and their reposts) and blocked companies are left out.
  const search = { q, country, includeAgencies, functions, levels, metros, remote, userId: session?.user.id };
  const [{ items, hasMore }, counts] = await Promise.all([searchJobs({ ...search, page, sort }), filterCounts(search)]);

  const baseQuery: Record<string, string> = { ...(q && { q }), ...(country && { country }), ...(includeAgencies && { agencies: "1" }) };
  const filterQuery = Object.fromEntries(
    (Object.entries(FILTER_KEYS) as [FilterName, string][]).filter(([n]) => selected[n].length).map(([n, key]) => [key, selected[n].join(",")]),
  );
  // Filters and sort carry over to other pages and to a new search.
  const keptQuery: Record<string, string> = { ...filterQuery, ...(sort !== "relevant" && { sort }) };
  const pageHref = (p: number) => ({ pathname: "/jobs" as const, query: { ...baseQuery, ...keptQuery, page: String(p) } });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>

      <form className="mt-6 flex flex-wrap items-center gap-3" action="">
        <input
          name="q"
          defaultValue={q}
          placeholder={t("search")}
          className="min-w-64 flex-1 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-500"
        />
        <select name="country" defaultValue={country ?? ""} className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">
          <option value="">{t("allCountries")}</option>
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>{t(c)}</option>
          ))}
        </select>
        {/* A new search keeps the filters. */}
        {Object.entries(keptQuery).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <button className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">{t("submit")}</button>
        <label className="flex w-full items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" name="agencies" value="1" defaultChecked={includeAgencies} />
          {t("includeAgencies")}
        </label>
      </form>

      <JobFilters selected={selected} counts={counts} baseQuery={baseQuery} country={country} sort={sort} />

      {!signedIn && (
        <p className="mt-6 text-sm text-stone-500">
          <Link href="/login" className="underline">{t("loginToSave")}</Link>
        </p>
      )}

      <ul className="mt-6 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
        {items.length === 0 && <li className="p-6 text-sm text-stone-500">{t("empty")}</li>}
        {items.map((job) => (
          <JobRow key={job.id} job={job} signedIn={signedIn} />
        ))}
      </ul>

      <div className="mt-6 flex justify-between text-sm">
        {page > 1 ? <Link href={pageHref(page - 1)} className="text-stone-600 hover:text-stone-900">← {t("prev")}</Link> : <span />}
        {hasMore && <Link href={pageHref(page + 1)} className="text-stone-600 hover:text-stone-900">{t("next")} →</Link>}
      </div>
    </div>
  );
}

async function JobRow({ job, signedIn }: { job: JobListItem; signedIn: boolean }) {
  const t = await getTranslations("jobs");
  const format = await getFormatter();
  const isNew = Date.now() - job.postedAt.getTime() < 3 * 24 * 3600 * 1000;
  const place = [job.city, job.country && t(job.country)].filter(Boolean).join(", ");
  const mode = job.remoteType === "remote" ? t("remote") : job.remoteType === "hybrid" ? t("hybrid") : null;
  const tf = await getTranslations("filters");
  // "mid" is only the default for titles without a level word, so it isn't shown.
  const level = job.seniority === "mid" ? null : tf(`level.${job.seniority}`);

  return (
    <li className="flex items-start gap-4 p-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-medium">{job.title}</h2>
          {isNew && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-800">{t("new")}</span>}
          {job.postingCount > 1 && (
            <span title={t("repostedHint")} className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
              {t("reposted", { count: job.postingCount - 1 })}
            </span>
          )}
          {(job.companyType === "staffing_agency" || job.companyType === "training_placement") && (
            <span className="rounded bg-stone-200 px-1.5 py-0.5 text-xs text-stone-700">{t("agency")}</span>
          )}
        </div>
        <p className="mt-1 text-sm text-stone-600">
          {job.companyName}
          {place && ` · ${place}`}
          {mode && ` · ${mode}`}
          {level && ` · ${level}`}
          {` · ${t("posted", { when: format.relativeTime(job.postedAt) })}`}
        </p>
        {signedIn && (
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-stone-500">
            <form action={markApplied.bind(null, job.id)}>
              <button className="hover:text-emerald-700">✓ {t("markApplied")}</button>
            </form>
            <form action={hideJob.bind(null, job.id)}>
              <button className="hover:text-stone-900">{t("hide")}</button>
            </form>
            <form action={blockCompany.bind(null, job.companyId)}>
              <button className="hover:text-red-700">{t("blockCompany")}</button>
            </form>
          </div>
        )}
      </div>
      <a
        href={job.applyUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 rounded-md border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100"
      >
        {t("apply")}
      </a>
    </li>
  );
}
