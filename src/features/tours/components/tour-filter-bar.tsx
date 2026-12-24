"use client";

/**
 * The Tours list's drop-down filters (24 Dec 2026): picking one shows the result at once. A plain
 * GET form underneath, so it still works (with "Show") before or without JavaScript.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { TOUR_FILTER_KEYS, TOUR_FILTER_LABELS, TOUR_SORTS, type TourFilterOption, type TourFilterOptions, type TourFilters, type TourSort } from "../tour-list-filters";

const SELECT =
  "h-10 w-full min-w-0 cursor-pointer appearance-auto rounded-xl border bg-white px-3 text-[0.9rem] outline-none transition-[border-color,box-shadow] hover:border-ink/35 focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)]";

type Props = {
  basePath: string;
  filters: TourFilters;
  sort: TourSort;
  options: TourFilterOptions;
  /** The list's other choices (type, status, search), kept when a filter changes. */
  keep: Record<string, string>;
  /** The list without these filters. */
  clearHref: string;
};

export function TourFilterBar({ basePath, filters, sort, options, keep, clearHref }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const chosen = TOUR_FILTER_KEYS.filter((key) => filters[key]).length;

  const show = (form: HTMLFormElement) => {
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(form)) if (typeof value === "string" && value) params.set(name, value);
    const query = params.toString();
    startTransition(() => router.push(query ? `${basePath}?${query}` : basePath, { scroll: false }));
  };

  return (
    <form
      // The address decides what is chosen: Back and "Clear filters" reset the boxes too.
      key={JSON.stringify([filters, sort, keep])}
      action={basePath}
      method="get"
      aria-label="Filter tours"
      aria-busy={pending}
      onChange={(e) => show(e.currentTarget)}
      className={`rounded-2xl border border-ink/10 bg-white p-4 transition-opacity ${pending ? "opacity-60" : ""}`}
    >
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {TOUR_FILTER_KEYS.map((key) => (
          <Box key={key} name={key} label={TOUR_FILTER_LABELS[key]} value={filters[key]} active={Boolean(filters[key])}>
            <option value="">All</option>
            <Options options={options[key]} chosen={filters[key]} />
          </Box>
        ))}
        <Box name="sort" label="Sort by" value={sort} active={Boolean(sort)}>
          {TOUR_SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Box>
      </div>
      <noscript>
        <button type="submit" className="mt-3 h-10 rounded-xl border border-ink/15 px-4 text-[0.9rem] font-medium">
          Show
        </button>
      </noscript>
      {chosen ? (
        <p className="mt-3 text-[0.88rem] text-moss">
          {chosen === 1 ? "1 filter on." : `${chosen} filters on.`}{" "}
          <Link href={clearHref} className="font-medium text-river hover:underline">
            Clear filters
          </Link>
        </p>
      ) : null}
    </form>
  );
}

function Box({ name, label, value, active, children }: { name: string; label: string; value: string; active: boolean; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[0.8rem] font-medium text-moss">{label}</span>
      <select name={name} defaultValue={value} className={`${SELECT} ${active ? "border-river font-medium" : "border-ink/15"}`}>
        {children}
      </select>
    </label>
  );
}

/** The choices with their counts; those of two lists (themes) under their own headings. */
function Options({ options, chosen }: { options: TourFilterOption[]; chosen: string }) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  const option = (o: TourFilterOption) => (
    <option key={o.value} value={o.value}>
      {o.label} ({o.count})
    </option>
  );
  return (
    <>
      {groups.map((group) => {
        const list = options.filter((o) => (o.group ?? "") === group).map(option);
        return group ? (
          <optgroup key={group} label={group}>
            {list}
          </optgroup>
        ) : (
          list
        );
      })}
      {/* An old link to something since deleted: say so, not "All". */}
      {chosen && !options.some((o) => o.value === chosen) ? <option value={chosen}>Not in the list any more (0)</option> : null}
    </>
  );
}
