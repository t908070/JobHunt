/** URL keys of the multi-value job filters; values are comma-separated: ?fn=software,data_ai */
export const FILTER_KEYS = { functions: "fn", levels: "level", metros: "area", remote: "remote" } as const;
export type FilterName = keyof typeof FILTER_KEYS;
export type FilterSelection = Record<FilterName, string[]>;

/** Result order: "relevant" (default) mixes companies; "newest" is by posting date. URL: ?sort=newest */
export const JOB_SORTS = ["relevant", "newest"] as const;
export type JobSort = (typeof JOB_SORTS)[number];
