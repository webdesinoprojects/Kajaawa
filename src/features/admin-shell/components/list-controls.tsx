import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon } from "@/ui/icons";

/**
 * Controls for admin list pages: status tabs with counts, a search box and page
 * links. Server components that only build links and a plain GET form, so they
 * work without JavaScript and every filter has its own URL.
 */

type Filters = { status: string; q: string; page?: number };

/** A list's other filters (e.g. the kind of page), kept in every link. Empty values are left out. */
type Keep = Record<string, string>;

/** Builds `basePath?status=…&q=…&page=…`, leaving out defaults. */
export function listHref(basePath: string, { status, q, page }: Filters, defaultStatus: string, keep: Keep = {}): string {
  const params = new URLSearchParams(Object.entries(keep).filter(([, v]) => v));
  if (status !== defaultStatus) params.set("status", status);
  if (q) params.set("q", q);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function StatusTabs({
  basePath,
  tabs,
  current,
  counts,
  q,
  defaultStatus,
  keep,
}: {
  basePath: string;
  tabs: { id: string; label: string }[];
  current: string;
  counts: Record<string, number>;
  q: string;
  defaultStatus: string;
  keep?: Keep;
}) {
  return (
    <nav aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto scrollbar-none px-1">
      {tabs.map((tab) => {
        const active = tab.id === current;
        return (
          <Link
            key={tab.id}
            href={listHref(basePath, { status: tab.id, q }, defaultStatus, keep)}
            aria-current={active ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[0.92rem] transition-colors ${
              active ? "bg-river font-medium text-cloud" : "text-moss hover:bg-ink/5 hover:text-ink"
            }`}
          >
            {tab.label}
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[0.72rem] tabular-nums ${active ? "bg-white/15 text-cloud" : "bg-ink/6 text-moss"}`}
            >
              {counts[tab.id] ?? 0}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function SearchBox({ basePath, status, q, defaultStatus, placeholder, keep = {} }: { basePath: string; status: string; q: string; defaultStatus: string; placeholder: string; keep?: Keep }) {
  return (
    <form action={basePath} method="get" role="search" className="flex w-full gap-2 sm:w-auto">
      {status !== defaultStatus ? <input type="hidden" name="status" value={status} /> : null}
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <label className="sr-only" htmlFor="list-search">
        Search
      </label>
      <input
        id="list-search"
        name="q"
        type="search"
        defaultValue={q}
        placeholder={placeholder}
        maxLength={100}
        className="h-10 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3.5 text-[0.92rem] outline-none transition-[border-color,box-shadow] placeholder:text-moss/70 hover:border-ink/30 focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)] sm:w-72"
      />
      <button type="submit" className="h-10 shrink-0 rounded-xl border border-ink/15 bg-white px-4 text-[0.9rem] font-medium hover:border-ink/35">
        Search
      </button>
    </form>
  );
}

export function Pagination({
  basePath,
  status,
  q,
  page,
  pageCount,
  total,
  pageSize,
  defaultStatus,
  keep,
}: {
  basePath: string;
  status: string;
  q: string;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  defaultStatus: string;
  keep?: Keep;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const link = (p: number) => listHref(basePath, { status, q, page: p }, defaultStatus, keep);
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/15 bg-white px-3 text-[0.88rem] font-medium hover:border-ink/35";
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-[0.88rem] text-moss">
      <p>
        {from}–{to} of {total}
      </p>
      {pageCount > 1 ? (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={link(page - 1)} className={btn} rel="prev">
              <ArrowLeftIcon /> Newer
            </Link>
          ) : null}
          <span className="px-1 font-mono text-[0.8rem]">
            {page} / {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={link(page + 1)} className={btn} rel="next">
              Older <ArrowRightIcon />
            </Link>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}

/** Shown when a list (or a search) has nothing. */
export function EmptyList({ title, text, clearHref, clearLabel = "Clear the search" }: { title: string; text: string; clearHref?: string; clearLabel?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-ink/15 px-6 py-14 text-center">
      <p className="font-display text-[1.15rem] font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-moss">{text}</p>
      {clearHref ? (
        <Link href={clearHref} className="mt-4 inline-flex text-[0.92rem] font-medium text-river hover:underline">
          {clearLabel}
        </Link>
      ) : null}
    </div>
  );
}
