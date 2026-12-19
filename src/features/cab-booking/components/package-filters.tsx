"use client";

/**
 * One location's sightseeing taxi packages with filter chips (client request, 19 Dec 2026):
 * "All", then Duration and Price (a "Places covered" group was tried and removed at the client's
 * request, 19 Dec 2026). The chips fill themselves from the packages, so a new package needs no
 * setup, and a group with only one choice is left out. Filters combine (a duration and a price
 * together); inside one group a second tap on the chosen chip
 * clears it. The counts on the chips follow the other filters, so a chip never promises a
 * package it can't show. The cards themselves are drawn on the server and handed in.
 */
import { useMemo, useState } from "react";
import { formatInr } from "@/features/experiences/format";

export type FilterItem = {
  slug: string;
  days: number;
  /** The starting price per cab; 0 = on request (no price filter matches it). */
  price: number;
  card: React.ReactNode;
};

type Selection = { duration: number | null; price: string | null };
const NONE: Selection = { duration: null, price: null };

/** 1, 2, 3 days, and 4 stands for "4 Days or more". */
const durationOf = (days: number) => Math.min(Math.max(days, 1), 4);
const durationLabel = (d: number) => (d >= 4 ? "4+ Days" : `${d} Day${d > 1 ? "s" : ""}`);

const PRICE_BANDS = [
  { id: "u3", label: `Under ${formatInr(3000)}`, test: (p: number) => p > 0 && p < 3000 },
  { id: "3-6", label: `${formatInr(3000)} – ${formatInr(6000)}`, test: (p: number) => p >= 3000 && p < 6000 },
  { id: "6-10", label: `${formatInr(6000)} – ${formatInr(10000)}`, test: (p: number) => p >= 6000 && p < 10000 },
  { id: "10+", label: `${formatInr(10000)} & above`, test: (p: number) => p >= 10000 },
] as const;

const matches = (item: FilterItem, sel: Selection, skip?: keyof Selection) =>
  (skip === "duration" || sel.duration === null || durationOf(item.days) === sel.duration) &&
  (skip === "price" || sel.price === null || PRICE_BANDS.find((b) => b.id === sel.price)?.test(item.price) === true);

export function PackageFilters({ items, emptyName }: { items: FilterItem[]; emptyName: string }) {
  const [sel, setSel] = useState<Selection>(NONE);

  // The chips on offer, from every package of this location (not only the shown ones).
  const options = useMemo(() => {
    const durations = [...new Set(items.map((i) => durationOf(i.days)))].sort((a, b) => a - b);
    const prices = PRICE_BANDS.filter((b) => items.some((i) => b.test(i.price)));
    return { durations, prices };
  }, [items]);

  const shown = items.filter((i) => matches(i, sel));
  const filtering = sel.duration !== null || sel.price !== null;
  const count = (group: keyof Selection, test: (i: FilterItem) => boolean) => items.filter((i) => matches(i, sel, group) && test(i)).length;
  const toggle = <K extends keyof Selection>(group: K, value: Selection[K]) => setSel((s) => ({ ...s, [group]: s[group] === value ? null : value }));

  const groups: Group[] = [
    { key: "duration", title: "Duration", chips: options.durations.map((d) => ({ value: d, label: durationLabel(d), n: count("duration", (i) => durationOf(i.days) === d) })) },
    { key: "price", title: "Price per cab", chips: options.prices.map((b) => ({ value: b.id, label: b.label, n: count("price", (i) => b.test(i.price)) })) },
  ];
  const useful = groups.filter((g) => g.chips.length > 1);

  return (
    <div className="flex flex-col gap-4">
      {useful.length ? (
        <div role="group" aria-label="Filter the packages" className="flex flex-col gap-2.5">
          {/* "All", Duration and Price share one line (they wrap on a narrow screen). */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Chip pressed={!filtering} onClick={() => setSel(NONE)}>
              All <span className="opacity-60 tabular-nums">{items.length}</span>
            </Chip>
            {useful.map((g) => (
              <ChipRow key={g.key} group={g} sel={sel} toggle={toggle} />
            ))}
          </div>
        </div>
      ) : null}

      <p aria-live="polite" className={filtering ? "text-[0.85rem] text-moss" : "sr-only"}>
        Showing {shown.length} of {items.length} package{items.length === 1 ? "" : "s"}
        {filtering ? (
          <>
            {" · "}
            <button type="button" onClick={() => setSel(NONE)} className="cursor-pointer font-medium text-river underline underline-offset-4">
              Clear filters
            </button>
          </>
        ) : null}
      </p>

      {shown.length ? (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {shown.map((i) => (
            <li key={i.slug}>{i.card}</li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-moss">No {emptyName} packages match these filters.</p>
          <button type="button" onClick={() => setSel(NONE)} className="cursor-pointer font-medium text-river underline underline-offset-4">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

type Group = { key: keyof Selection; title: string; chips: { value: Selection[keyof Selection]; label: string; n: number }[] };

/** One filter group: its small title, then its chips. */
function ChipRow({ group, sel, toggle }: { group: Group; sel: Selection; toggle: <K extends keyof Selection>(group: K, value: Selection[K]) => void }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="shrink-0 text-[0.78rem] font-medium text-moss">{group.title}</span>
      <div className="flex flex-wrap gap-1.5">
        {group.chips.map((c) => (
          <Chip key={String(c.value)} pressed={sel[group.key] === c.value} disabled={c.n === 0 && sel[group.key] !== c.value} onClick={() => toggle(group.key, c.value as never)}>
            {c.label} <span className="opacity-60 tabular-nums">{c.n}</span>
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ pressed, disabled, onClick, children }: { pressed: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-ink/15 bg-fog px-3 py-1 text-[0.82rem] font-medium whitespace-nowrap transition-colors hover:border-ink/40 disabled:cursor-default disabled:opacity-40 disabled:hover:border-ink/15 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
    >
      {children}
    </button>
  );
}
