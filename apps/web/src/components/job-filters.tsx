"use client";

import { useRouter } from "@/i18n/navigation";
import { JOB_FUNCTIONS, METROS, REMOTE_TYPES, SENIORITY_LEVELS, type Country, type Metro } from "@jobhunt/shared";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { FILTER_KEYS, JOB_SORTS, type FilterName, type FilterSelection, type JobSort } from "@/lib/job-filter-keys";

export type FilterCountsProp = Record<FilterName, Partial<Record<string, number>>>;

interface Props {
  selected: FilterSelection;
  counts: FilterCountsProp;
  /** The rest of the search (q, country, agencies), kept when a filter changes. */
  baseQuery: Record<string, string>;
  country?: Country;
  sort: JobSort;
}

export function JobFilters({ selected, counts, baseQuery, country, sort }: Props) {
  const t = useTranslations("filters");
  const router = useRouter();
  const [pending, start] = useTransition();
  // Shown at once while the page reloads with the new results.
  const [current, setCurrent] = useState(selected);
  useEffect(() => setCurrent(selected), [selected]);

  const apply = (next: FilterSelection, nextSort: JobSort = sort) => {
    setCurrent(next);
    const query: Record<string, string> = { ...baseQuery, ...(nextSort !== "relevant" && { sort: nextSort }) };
    for (const [name, key] of Object.entries(FILTER_KEYS) as [FilterName, string][]) {
      if (next[name].length) query[key] = next[name].join(",");
    }
    start(() => router.push({ pathname: "/jobs", query }, { scroll: false }));
  };
  const toggle = (name: FilterName, value: string) => {
    const values = current[name];
    apply({ ...current, [name]: values.includes(value) ? values.filter((v) => v !== value) : [...values, value] });
  };
  const clear = (...names: FilterName[]) => apply({ ...current, ...Object.fromEntries(names.map((n) => [n, []])) });

  const metros = (Object.keys(METROS) as Metro[]).filter((m) => !country || METROS[m].country === country);
  const anySelected = Object.values(current).some((v) => v.length);

  return (
    <div className={`mt-4 ${pending ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown label={t("function")} selectedCount={current.functions.length} onClear={() => clear("functions")}>
          <Options
            values={JOB_FUNCTIONS}
            label={(v) => t(`fn.${v}`)}
            selected={current.functions}
            counts={counts.functions}
            onToggle={(v) => toggle("functions", v)}
          />
        </Dropdown>
        <Dropdown label={t("seniority")} selectedCount={current.levels.length} onClear={() => clear("levels")}>
          <Options
            values={SENIORITY_LEVELS}
            label={(v) => t(`level.${v}`)}
            selected={current.levels}
            counts={counts.levels}
            onToggle={(v) => toggle("levels", v)}
          />
        </Dropdown>
        <Dropdown
          label={t("location")}
          selectedCount={current.metros.length + current.remote.length}
          onClear={() => clear("metros", "remote")}
        >
          <p className="px-3 pb-1 pt-2 text-xs font-medium text-stone-500">{t("workMode")}</p>
          <Options
            values={REMOTE_TYPES}
            label={(v) => t(`remote.${v}`)}
            selected={current.remote}
            counts={counts.remote}
            onToggle={(v) => toggle("remote", v)}
          />
          <p className="border-t border-stone-100 px-3 pb-1 pt-2 text-xs font-medium text-stone-500">{t("area")}</p>
          <Options
            values={metros}
            label={(v) => t(`metro.${v}`)}
            selected={current.metros}
            counts={counts.metros}
            onToggle={(v) => toggle("metros", v)}
          />
        </Dropdown>
        {anySelected && (
          <button onClick={() => clear("functions", "levels", "metros", "remote")} className="px-2 text-sm text-stone-500 hover:text-stone-900">
            {t("clearAll")}
          </button>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-stone-500">
          {t("sortBy")}
          <select
            value={sort}
            onChange={(e) => apply(current, e.target.value as JobSort)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900"
          >
            {JOB_SORTS.map((s) => (
              <option key={s} value={s}>{t(`sort.${s}`)}</option>
            ))}
          </select>
        </label>
      </div>

      {anySelected && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(FILTER_KEYS) as FilterName[]).flatMap((name) =>
            current[name].map((v) => (
              <button
                key={`${name}:${v}`}
                onClick={() => toggle(name, v)}
                className="flex items-center gap-1 rounded-full bg-stone-900 px-3 py-1 text-xs text-white hover:bg-stone-700"
              >
                {chipLabel(t, name, v)}
                <span aria-label={t("remove")}>×</span>
              </button>
            )),
          )}
        </div>
      )}
    </div>
  );
}

function chipLabel(t: ReturnType<typeof useTranslations<"filters">>, name: FilterName, v: string) {
  const prefix = { functions: "fn", levels: "level", metros: "metro", remote: "remote" }[name];
  return t(`${prefix}.${v}` as Parameters<typeof t>[0]);
}

function Dropdown({
  label,
  selectedCount,
  onClear,
  children,
}: {
  label: string;
  selectedCount: number;
  onClear: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("filters");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const active = selectedCount > 0;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
          active ? "border-stone-900 bg-stone-100 font-medium" : "border-stone-300 bg-white hover:border-stone-500"
        }`}
      >
        {label}
        {active && <span className="rounded-full bg-stone-900 px-1.5 text-xs text-white">{selectedCount}</span>}
        <span className="text-stone-400">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 z-20 mt-1 max-h-96 w-64 overflow-y-auto rounded-lg border border-stone-200 bg-white py-1 shadow-lg">
          {children}
          {active && (
            <button onClick={onClear} className="w-full border-t border-stone-100 px-3 py-2 text-left text-xs text-stone-500 hover:text-stone-900">
              {t("clear")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Options<T extends string>({
  values,
  label,
  selected,
  counts,
  onToggle,
}: {
  values: readonly T[];
  label: (v: T) => string;
  selected: string[];
  counts: Partial<Record<string, number>>;
  onToggle: (v: T) => void;
}) {
  return (
    <ul>
      {values.map((v) => {
        const n = counts[v] ?? 0;
        const checked = selected.includes(v);
        // Options with no jobs are hidden, unless already picked.
        if (!n && !checked) return null;
        return (
          <li key={v}>
            <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-stone-50">
              <input type="checkbox" checked={checked} onChange={() => onToggle(v)} className="accent-stone-900" />
              <span className="flex-1">{label(v)}</span>
              <span className="text-xs tabular-nums text-stone-400">{n}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
