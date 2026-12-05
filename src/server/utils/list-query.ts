import "server-only";

/**
 * Reading a list page's filters from the URL (?status=new&q=asha&page=2), safely.
 * Unknown values fall back to defaults instead of erroring.
 */

export const PAGE_SIZE = 20;

export type ListQuery<S extends string> = { status: S | "all"; q: string; page: number };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseListQuery<S extends string>(params: Params, statuses: readonly S[], fallback: S | "all"): ListQuery<S> {
  const status = one(params.status);
  const page = Number.parseInt(one(params.page), 10);
  return {
    status: status === "all" || (statuses as readonly string[]).includes(status) ? (status as S | "all") : fallback,
    // Long searches are cut; they only ever match names, emails and phones.
    q: one(params.q).trim().slice(0, 100),
    page: Number.isFinite(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

export type Paged<T> = {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
  /** How many of each status (for the tabs), ignoring the search. */
  counts: Record<string, number>;
};
