"use client";

/**
 * "Top things to do": every experience in a grid, with theme chips that stay
 * in reach (sticky) as you scroll the list.
 *  - Chips are multi-select. Picked chips move to the front; tap again (or Clear)
 *    to unpick. A result must carry at least one picked theme.
 *  - Nothing changes in the URL; results update in place, best-ranked first.
 *  - Like the Tours page (client request, 19 Dec 2026): 20 at a time, only complete rows while
 *    more remain (18 on a 3-column screen), then "Show more" adds the next batch in place.
 *  - Like the Tours page (decided 19 Dec 2026): with themes picked and more results remaining,
 *    "See all N adventure experiences →" links to each picked theme's own page instead of
 *    "Show more"; when all matching ones fit, no button shows.
 *  - `interlude`: the dark box after the first few cards, as on the Tours page (its own text).
 *  - On an experience theme page (`phrase` given, no themes): just the grid, no chips (19 Dec 2026).
 */
import Link from "next/link";
import { Fragment, useMemo, useRef, useState } from "react";
import type { Destination, DestinationListing } from "@/content/destinations/schema";
import { ArrowRightIcon, CheckIcon, CrossIcon } from "@/ui/icons";
import { destinationExperienceThemePath } from "@/content/destinations/slugs";
import { fullRows, useGridColumns } from "./grid-columns";
import { INTERLUDE_AFTER, InterludeCard, type Interlude } from "./interlude-card";
import { TourCard } from "./tour-card";

const PAGE = 20;
/** Must match the grid below: 4 columns from lg (64rem), 3 from md (48rem), 2 from sm (40rem). */
const GRID_QUERIES = ["(min-width: 64rem)", "(min-width: 48rem)", "(min-width: 40rem)"] as const;

type Props = {
  name: string;
  experiences: DestinationListing[];
  themes: Destination["experienceThemes"];
  /** The destination's slug: picked themes then link to their own pages ("See all …"). */
  slug?: string;
  /** The themes with their own page (switched on in Theme pages, 21 Dec 2026). */
  themePages?: readonly string[];
  /** On an experience theme page: how the theme reads ("adventure"), for the count line. */
  phrase?: string;
  /** The dark box between the cards; none = no box. */
  interlude?: Interlude | null;
};

export function ThingsBrowser({ name, experiences, themes, slug, phrase, themePages = [], interlude }: Props) {
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const top = useRef<HTMLDivElement>(null);
  const chipRow = useRef<HTMLUListElement>(null);

  // Only themes that something actually carries.
  const options = themes.filter((t) => experiences.some((e) => e.experienceThemes.includes(t.id)));
  const chips = [...picked.map((id) => options.find((o) => o.id === id)!).filter(Boolean), ...options.filter((o) => !picked.includes(o.id))];

  // Listings arrive in rank order; more matching themes first, rank breaks ties.
  const results = useMemo(() => {
    if (!picked.length) return experiences;
    return experiences
      .map((e, i) => ({ e, i, hits: e.experienceThemes.filter((t) => picked.includes(t)).length }))
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits || a.i - b.i)
      .map((x) => x.e);
  }, [experiences, picked]);

  const cols = useGridColumns(GRID_QUERIES);
  // The box takes one place in the grid, so the last row stays complete with it.
  const box = interlude && results.length > INTERLUDE_AFTER ? 1 : 0;
  const shown = results.slice(0, Math.max(0, fullRows(limit, results.length + box, cols) - box));
  const remaining = results.length - shown.length;
  // With themes picked, the rest is on each theme's own page: one link per picked theme (in the
  // order picked), counting the things to do with it. Straight to the list (no "#" in the address).
  // Only when every picked theme has its own page (21 Dec 2026); otherwise "Show more" here.
  const linked = Boolean(slug) && picked.length > 0 && picked.every((id) => themePages.includes(id));
  const seeAll =
    slug && linked && remaining > 0
      ? picked.flatMap((id) => {
          const theme = options.find((o) => o.id === id);
          const count = experiences.filter((e) => e.experienceThemes.includes(id)).length;
          return theme && count ? [{ id, count, label: theme.label.toLowerCase(), href: destinationExperienceThemePath(slug, id) }] : [];
        })
      : [];

  const apply = (next: string[]) => {
    setPicked(next);
    setLimit(PAGE);
    chipRow.current?.scrollTo({ left: 0 });
    requestAnimationFrame(() => {
      const el = top.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    });
  };
  const toggle = (id: string) => apply(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  return (
    <div ref={top} className="scroll-mt-40 md:scroll-mt-44">
      {options.length ? (
        <div className="sticky top-[calc(var(--header-h)+4rem+env(safe-area-inset-top,0px))] z-30 border-y border-ink/10 bg-cloud/90 backdrop-blur-md md:top-[calc(var(--header-h)+4.5rem)]">
          <div className="wrap flex items-center gap-2 py-2.5">
            <ul ref={chipRow} aria-label={`Filter things to do in ${name}`} className="scrollbar-none flex min-w-0 flex-1 gap-2 overflow-x-auto">
              {chips.map((c) => {
                const on = picked.includes(c.id);
                return (
                  <li key={c.id} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(c.id)}
                      className="group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-fog py-1.5 pr-3.5 pl-2.5 font-display text-[0.85rem] font-medium transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog sm:text-[0.92rem]"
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
                );
              })}
            </ul>
            {picked.length ? (
              <button type="button" onClick={() => apply([])} aria-label="Clear filters" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 py-1.5 text-[0.85rem] font-medium text-moss transition-colors hover:text-ink">
                <CrossIcon />
                <span className="hidden sm:inline">Clear</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="wrap flex flex-col gap-8 pt-6">
        <p aria-live="polite" className="text-[0.95rem] text-moss">
          <span className="font-semibold text-ink tabular-nums">{results.length}</span>{" "}
          {phrase ? `${phrase} ${results.length === 1 ? "experience" : "experiences"} in ${name}` : (
            <>
              {results.length === 1 ? "thing" : "things"} to do
              {picked.length ? "" : ` in ${name}`}
            </>
          )}
        </p>
        {shown.length ? (
          <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {shown.map((l, i) => (
              <Fragment key={l.id}>
                <li>
                  <TourCard listing={l} gallery rowOnPhone sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, (min-width: 640px) 45vw, 34vw" />
                </li>
                {interlude && i === INTERLUDE_AFTER - 1 && shown.length > INTERLUDE_AFTER ? (
                  <li>
                    <InterludeCard interlude={interlude} />
                  </li>
                ) : null}
              </Fragment>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-xl bg-fog p-8">
            <p className="font-display text-[1.3rem] font-semibold">Nothing matches that mix yet.</p>
            <button type="button" onClick={() => apply([])} className="cursor-pointer font-display font-semibold underline decoration-mandarin decoration-2 underline-offset-[6px]">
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
                  data-scroll-to="all"
                  className="group inline-flex items-center gap-3 rounded-full border border-ink/20 py-2 pr-2 pl-6 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
                >
                  See all {t.count} {t.label} {t.count === 1 ? "experience" : "experiences"}
                  <span className="grid size-8 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:bg-mandarin group-hover:text-ink">
                    <ArrowRightIcon />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : remaining > 0 && !linked ? (
          <button
            type="button"
            onClick={() => setLimit((n) => n + PAGE)}
            className="mx-auto inline-flex cursor-pointer items-center rounded-full border border-ink/20 px-7 py-3 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
          >
            Show more
          </button>
        ) : null}
      </div>
    </div>
  );
}
