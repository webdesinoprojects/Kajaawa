"use client";

/**
 * The hub's tour list, under a sticky bar with a "Filters" button and theme chips.
 * (Experiences, cabs and attractions live on the destination page above it.)
 *
 *  - Desktop: a filter sidebar on the left, applied as you tick.
 *  - Phones and tablets: a sticky bar with "Filters" (bottom sheet / right
 *    panel) and quick theme chips that toggle the same filters.
 *  - Within a group, picks widen the results (OR); across groups they narrow (AND).
 *    Tours matching more picked themes come first, then the hub's own `rank`.
 *  - Everything updates in place (no URL change). 20 cards at a time (19 tours + the
 *    interlude card; if the last row would be incomplete while more tours remain, the
 *    1–2 trailing cards wait behind "Show more" so every visible row stays full). With
 *    no theme picked (or only lengths), "Show more" adds the next batch. With themes
 *    picked and more results remaining, "See all N family tours →" links to each picked
 *    theme's own page instead, carrying the picked lengths (?length=…); when all
 *    matching tours fit on the page, no button shows (15 Dec 2026).
 *  - Changes morph the cards into place with the View Transitions API where
 *    available; elsewhere, or with reduced motion, they just update.
 */
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Destination, DestinationListing } from "@/content/destinations/schema";
import { ArrowRightIcon, CheckIcon, CrossIcon } from "@/ui/icons";
import { EMPTY, FilterGroups, FilterSheet, type Duration, type Filters } from "./filter-sheet";
import { TourCard } from "./tour-card";
import { destinationThemePath } from "@/content/destinations/slugs";
import { DURATION_LABEL, durationOf, lengthParam, phraseOf } from "../tour-length";

const PAGE = 20;
/** The content card sits after this many results ("content in between"). */
const INTERLUDE_AFTER = 5;

const GRID_QUERIES = ["(min-width: 85rem)", "(min-width: 48rem)", "(min-width: 40rem)"] as const;

function getGridColumns() {
  if (typeof window === "undefined") return 4;
  if (window.matchMedia(GRID_QUERIES[0]).matches) return 4;
  if (window.matchMedia(GRID_QUERIES[1]).matches) return 3;
  if (window.matchMedia(GRID_QUERIES[2]).matches) return 2;
  return 1;
}

function subscribeGridColumns(cb: () => void) {
  const lists = GRID_QUERIES.map((q) => window.matchMedia(q));
  lists.forEach((m) => m.addEventListener("change", cb));
  return () => lists.forEach((m) => m.removeEventListener("change", cb));
}

type Props = Pick<Destination, "name" | "slug" | "categories" | "listings" | "interlude">;

const filterCount = (f: Filters) => f.themes.length + f.durations.length;

/** Does a tour pass the filters? Returns its theme-hit count (for ordering), or -1 to drop it. */
function score(l: DestinationListing, f: Filters): number {
  const hits = l.categories.filter((c) => f.themes.includes(c)).length;
  if (f.themes.length && hits === 0) return -1;
  const duration = durationOf(l);
  if (f.durations.length && (duration === null || !f.durations.includes(duration))) return -1;
  return hits;
}

/** Listings arrive in the picked order; more theme hits first, that order breaks ties. */
function select(listings: DestinationListing[], f: Filters): DestinationListing[] {
  return listings
    .map((l, i) => ({ l, i, s: score(l, f) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.l);
}

function withTransition(update: () => void) {
  // Phones skip the reflow animation: its snapshots draw above the fixed header and
  // enquiry bar, and the jump back to the list top makes them glitch.
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 767px)").matches;
  if (reduced || typeof document.startViewTransition !== "function") return update();
  document.startViewTransition(() => flushSync(update));
}

export function HubBrowser({ name, slug, categories, listings, interlude }: Props) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [limit, setLimit] = useState(PAGE);
  const [sheetOpen, setSheetOpen] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const chipRow = useRef<HTMLUListElement>(null);

  const results = useMemo(() => select(listings, filters), [listings, filters]);
  const countFor = (f: Filters) => select(listings, f).length;

  // Option lists with totals (how many tours carry each option).
  // Themes no tour carries yet are left out, like empty durations.
  const themeOptions = categories.map((c) => ({ id: c.id, label: c.label, count: listings.filter((l) => l.categories.includes(c.id)).length })).filter((o) => o.count > 0);
  const durationOptions = (Object.keys(DURATION_LABEL) as Duration[]).map((id) => ({ id, label: DURATION_LABEL[id], count: listings.filter((l) => durationOf(l) === id).length })).filter((o) => o.count > 0);

  const backToTop = () =>
    requestAnimationFrame(() => {
      const el = top.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    });
  const apply = (next: Filters) => {
    withTransition(() => {
      setFilters(next);
      setLimit(PAGE);
    });
    // Picked chips move to the front, so show the row from its start.
    chipRow.current?.scrollTo({ left: 0 });
    backToTop();
  };
  const toggle = <K extends keyof Filters>(key: K, id: Filters[K][number]) => {
    const list = filters[key] as string[];
    apply({ ...filters, [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  };
  const toggleTheme = (id: string) => toggle("themes", id);

  // Theme chips: picked ones first (in the order picked), then the rest.
  const quick = themeOptions.map((o) => ({ id: o.id, label: o.label, on: filters.themes.includes(o.id) }));
  const chips = [...quick.filter((c) => c.on).sort((a, b) => filters.themes.indexOf(a.id) - filters.themes.indexOf(b.id)), ...quick.filter((c) => !c.on)];

  const cols = useSyncExternalStore(subscribeGridColumns, getGridColumns, () => 4);
  const active = filterCount(filters);
  const hasInterlude = Boolean(interlude) && results.length > INTERLUDE_AFTER;
  const totalCards = results.length + (hasInterlude ? 1 : 0);
  const targetCards = Math.min(limit, totalCards);
  // Hold back 1–2 trailing cards behind "Show more" whenever they would leave an incomplete last row.
  const visibleCards = targetCards < totalCards ? Math.floor(targetCards / cols) * cols : totalCards;
  const tourLimit = Math.max(0, visibleCards - (hasInterlude ? 1 : 0));
  const shown = results.slice(0, tourLimit);
  const remaining = results.length - shown.length;
  // With themes picked, the rest is on each theme's own page: one link per picked theme
  // (in the order picked), counting its tours with the picked lengths. None that would show 0.
  const lengths = lengthParam(filters.durations);
  const lengthNote = filters.durations.length ? ` (${filters.durations.map((d) => DURATION_LABEL[d]).join(" or ")})` : "";
  const seeAll =
    filters.themes.length && remaining > 0
      ? filters.themes.flatMap((id) => {
          const theme = categories.find((c) => c.id === id);
          const count = theme ? countFor({ themes: [id], durations: filters.durations }) : 0;
          if (!theme || !count) return [];
          // "#tours": straight to the list, past the hero (decided 15 Dec 2026).
          return [{ id, count, phrase: phraseOf(theme), href: `${destinationThemePath(slug, id)}${lengths ? `?length=${lengths}` : ""}#tours` }];
        })
      : [];

  return (
    <div ref={top} className="scroll-mt-40 md:scroll-mt-44">
      {/* Phones and tablets: sticky bar with "Filters" + quick chips. */}
      <div className="sticky top-[calc(var(--header-h)+4rem+env(safe-area-inset-top,0px))] z-30 border-y border-ink/10 bg-cloud/90 backdrop-blur-md md:top-[calc(var(--header-h)+4.5rem)] lg:hidden">
        <div className="wrap flex items-center gap-2 py-2 sm:gap-3 sm:py-3">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink bg-ink py-1.5 pr-3 pl-2.5 font-display text-[0.8rem] font-semibold text-fog sm:gap-2 sm:py-2 sm:pr-4 sm:pl-3.5 sm:text-[0.92rem] transition-transform duration-300 ease-out-expo hover:-translate-y-px"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth="1.6" strokeLinecap="round">
              <path d="M2 4h7M12 4h2M2 12h2M7 12h7" />
              <circle cx="10.5" cy="4" r="1.6" />
              <circle cx="5.5" cy="12" r="1.6" />
            </svg>
            Filters
            {active ? <span className="grid size-5 place-items-center rounded-full bg-mandarin font-mono text-[0.7rem] text-ink tabular-nums">{active}</span> : null}
          </button>
          <span aria-hidden="true" className="h-7 w-px shrink-0 bg-ink/15" />
          <ul ref={chipRow} aria-label={`Quick filters for ${name}`} className="scrollbar-none relative -my-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1">
            {chips.map((c) => (
              <li key={c.id} className="shrink-0" style={{ viewTransitionName: `chip-${c.id}` }}>
                <button
                  type="button"
                  aria-pressed={c.on}
                  onClick={() => toggleTheme(c.id)}
                  className="group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-fog py-1.5 pr-3 pl-2 font-display text-[0.8rem] font-medium sm:gap-2 sm:py-2 sm:pr-4 sm:pl-3 sm:text-[0.92rem] transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-4 place-items-center rounded-full border border-ink/30 text-[0.6rem] text-transparent transition-colors group-aria-pressed:border-jade group-aria-pressed:bg-jade group-aria-pressed:text-river-deep"
                  >
                    <CheckIcon />
                  </span>
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
          {active ? (
            <button type="button" onClick={() => apply(EMPTY)} aria-label="Clear filters" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 py-2 text-[0.85rem] font-medium text-moss transition-colors hover:text-ink sm:px-3">
              <CrossIcon />
              <span className="hidden sm:inline">Clear</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="wrap pt-8 pb-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-10 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-12">
        {/* Desktop: filter sidebar. */}
        <aside aria-label="Filter tours" className="sticky top-[calc(var(--header-h)+1rem)] hidden max-h-[calc(100dvh-var(--header-h)-2rem)] flex-col overflow-hidden rounded-xl border border-ink/10 bg-fog lg:flex">
          <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4">
            <span className="flex items-center gap-2 font-display text-[1.1rem] font-bold tracking-[-0.01em]">
              Filters
              {active ? <span className="grid size-5 place-items-center rounded-full bg-mandarin font-mono text-[0.7rem] text-ink tabular-nums">{active}</span> : null}
            </span>
            {active ? (
              <button type="button" onClick={() => apply(EMPTY)} className="cursor-pointer text-[0.85rem] font-medium text-moss underline underline-offset-4 transition-colors hover:text-ink">
                Clear all
              </button>
            ) : null}
          </div>
          <div className="scrollbar-none overflow-y-auto overscroll-contain px-5 [&_fieldset]:py-4 [&_label]:py-2">
            <FilterGroups values={filters} themes={themeOptions} durations={durationOptions} onToggle={toggle} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
        <div aria-live="polite" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.95rem] text-moss">
          <span>
            <span className="font-semibold text-ink tabular-nums">{results.length}</span> {results.length === 1 ? "tour" : "tours"}
            {active ? "" : ` in ${name}`}
          </span>
          {active ? (
            <button type="button" onClick={() => apply(EMPTY)} className="cursor-pointer text-[0.85rem] font-medium text-ink underline underline-offset-4 sm:hidden">
              Clear filters
            </button>
          ) : null}
        </div>

        {shown.length ? (
          <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 sm:gap-y-10 md:grid-cols-3 min-[85rem]:grid-cols-4">
            {shown.map((listing, i) => (
              <Cell key={listing.id} listing={listing} interlude={i === INTERLUDE_AFTER - 1 && shown.length > INTERLUDE_AFTER ? interlude : null} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-xl bg-fog p-8">
            <p className="font-display text-[1.3rem] font-semibold">Nothing matches that mix yet.</p>
            <button type="button" onClick={() => apply(EMPTY)} className="cursor-pointer font-display font-semibold underline decoration-mandarin decoration-2 underline-offset-[6px]">
              Clear filters
            </button>
          </div>
        )}

        {seeAll.length ? (
          <ul className="flex flex-wrap justify-center gap-3">
            {seeAll.map((t) => (
              <li key={t.id}>
                <Link
                  href={t.href}
                  className="group inline-flex items-center gap-3 rounded-full border border-ink/20 py-2 pr-2 pl-6 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
                >
                  See all {t.count} {t.phrase} {t.count === 1 ? "tour" : "tours"}
                  {lengthNote}
                  <span className="grid size-8 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:bg-mandarin group-hover:text-ink">
                    <ArrowRightIcon />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : remaining > 0 && !filters.themes.length ? (
          <button
            type="button"
            onClick={() => withTransition(() => setLimit((n) => n + PAGE))}
            className="mx-auto inline-flex cursor-pointer items-center rounded-full border border-ink/20 px-7 py-3 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
          >
            Show more
          </button>
        ) : null}
        </div>
      </div>

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        applied={filters}
        themes={themeOptions}
        durations={durationOptions}
        countFor={countFor}
        onApply={(f) => apply(f)}
      />
    </div>
  );
}

/** One grid cell, followed by the content card when it is due. */
function Cell({ listing, interlude }: { listing: DestinationListing; interlude: Props["interlude"] | null }) {
  return (
    <>
      <li style={{ viewTransitionName: `res-${listing.id.replace(/[^a-zA-Z0-9-]/g, "-")}` }}>
        <TourCard listing={listing} gallery rowOnPhone sizes="(min-width: 1360px) 17vw, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, (min-width: 640px) 45vw, 34vw" />
      </li>
      {interlude ? (
        <li style={{ viewTransitionName: "res-interlude" }}>
          <aside className="relative flex h-full min-h-[22rem] flex-col justify-between gap-8 overflow-hidden rounded-xl bg-river-deep p-7 text-fog">
            {/* Contour lines, drawn once — a quiet nod to the hills. */}
            <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -right-16 -bottom-16 size-72 text-jade/15">
              {[90, 72, 54, 36, 18].map((r) => (
                <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeWidth="1" />
              ))}
            </svg>
            <div className="relative flex flex-col gap-4">
              <p className="font-display text-[1.6rem] leading-[1.08] font-bold tracking-[-0.02em]">{interlude.title}</p>
              <p className="text-[0.92rem] leading-relaxed text-fog/70">{interlude.text}</p>
            </div>
            <a
              href="#enquiry"
              className="group relative inline-flex items-center justify-between gap-3 self-start rounded-full bg-mandarin py-2 pr-2 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
            >
              {interlude.cta}
              <span className="grid size-9 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                <ArrowRightIcon />
              </span>
            </a>
          </aside>
        </li>
      ) : null}
    </>
  );
}
