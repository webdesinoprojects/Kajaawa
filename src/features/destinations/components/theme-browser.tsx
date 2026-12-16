"use client";

/**
 * A theme page's tour list ("Meghalaya family tour packages"): every tour with the theme,
 * all at once, with a length filter only (15 Dec 2026).
 *  - Desktop: the length filter in a sidebar, like the Tours page's.
 *  - Phones and tablets: the three lengths as chips in a sticky bar.
 *  - The picked lengths are in the address (`?length=2-3-days`), so the Tours page's
 *    "See all" link can open the page with them ticked, and the view can be shared.
 *    Ticking replaces the address (no extra Back step).
 *
 * The address is only known in the browser (the page is prerendered), so the list reads
 * it inside a Suspense boundary; the prerendered HTML is the unfiltered list.
 */
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { DestinationListing } from "@/content/destinations/schema";
import { CheckIcon, CrossIcon } from "@/ui/icons";
import { FilterGroups, type Duration } from "./filter-sheet";
import { TourCard } from "./tour-card";
import { DURATION_LABEL, DURATIONS, durationOf, lengthParam, parseLengthParam } from "../tour-length";

type Props = {
  /** How the theme reads in a sentence ("family", or its "Page title wording"). */
  theme: string;
  tours: DestinationListing[];
};

export function ThemeBrowser(props: Props) {
  return (
    <Suspense fallback={<List {...props} picked={[]} onPick={() => {}} />}>
      <FromAddress {...props} />
    </Suspense>
  );
}

function FromAddress(props: Props) {
  const params = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  // The Tours page's "See all" links end in "#tours" (straight to the list). On a click
  // Next scrolls before this page has settled, and the Tours page it came from is still
  // kept (hidden) with its own #tours, so the list's heading ended up under the header.
  // Once the list is in place, line its section up again (it has a scroll margin).
  useEffect(() => {
    if (window.location.hash !== "#tours") return;
    const frame = requestAnimationFrame(() => root.current?.closest("section")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const picked = parseLengthParam(params.get("length"));
  const onPick = (next: Duration[]) => {
    const query = new URLSearchParams(params.toString());
    const value = lengthParam(next);
    if (value) query.set("length", value);
    else query.delete("length");
    // Commas stay readable ("?length=2-3-days,4-days-plus").
    const search = query.toString().replace(/%2C/gi, ",");
    // Next keeps useSearchParams in step with the native history API.
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`);
  };
  return <List {...props} picked={picked} onPick={onPick} root={root} />;
}

function List({ theme, tours, picked, onPick, root }: Props & { picked: Duration[]; onPick: (next: Duration[]) => void; root?: React.Ref<HTMLDivElement> }) {
  const results = useMemo(() => (picked.length ? tours.filter((l) => {
    const d = durationOf(l);
    return d !== null && picked.includes(d);
  }) : tours), [tours, picked]);

  // Lengths no tour here has are left out, as on the Tours page; a picked one always shows, so it can be unticked.
  const options = DURATIONS.map((id) => ({ id, label: DURATION_LABEL[id], count: tours.filter((l) => durationOf(l) === id).length })).filter((o) => o.count > 0 || picked.includes(o.id));
  const toggle = (id: Duration) => onPick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const clear = () => onPick([]);
  const active = picked.length;
  const noun = results.length === 1 ? "tour" : "tours";

  return (
    <div ref={root} className="scroll-mt-40 md:scroll-mt-44">
      {/* Phones and tablets: sticky bar with the lengths as chips. */}
      <div className="sticky top-[calc(var(--header-h)+4rem+env(safe-area-inset-top,0px))] z-30 border-y border-ink/10 bg-cloud/90 backdrop-blur-md md:top-[calc(var(--header-h)+4.5rem)] lg:hidden">
        <div className="wrap flex items-center gap-2 py-2 sm:gap-3 sm:py-3">
          <ul aria-label="Filter by length" className="scrollbar-none -my-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1">
            {options.map((o) => {
              const on = picked.includes(o.id);
              return (
                <li key={o.id} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(o.id)}
                    className="group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-fog py-1.5 pr-3 pl-2 font-display text-[0.8rem] font-medium sm:gap-2 sm:py-2 sm:pr-4 sm:pl-3 sm:text-[0.92rem] transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-4 place-items-center rounded-full border border-ink/30 text-[0.6rem] text-transparent transition-colors group-aria-pressed:border-jade group-aria-pressed:bg-jade group-aria-pressed:text-river-deep"
                    >
                      <CheckIcon />
                    </span>
                    {o.label}
                  </button>
                </li>
              );
            })}
          </ul>
          {active ? (
            <button type="button" onClick={clear} aria-label="Clear filters" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 py-2 text-[0.85rem] font-medium text-moss transition-colors hover:text-ink sm:px-3">
              <CrossIcon />
              <span className="hidden sm:inline">Clear</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="wrap pt-8 pb-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-10 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-12">
        {/* Desktop: filter sidebar. */}
        <aside aria-label="Filter tours" className="sticky top-[calc(var(--header-h)+1rem)] hidden flex-col overflow-hidden rounded-xl border border-ink/10 bg-fog lg:flex">
          <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-4">
            <span className="flex items-center gap-2 font-display text-[1.1rem] font-bold tracking-[-0.01em]">
              Filters
              {active ? <span className="grid size-5 place-items-center rounded-full bg-mandarin font-mono text-[0.7rem] text-ink tabular-nums">{active}</span> : null}
            </span>
            {active ? (
              <button type="button" onClick={clear} className="cursor-pointer text-[0.85rem] font-medium text-moss underline underline-offset-4 transition-colors hover:text-ink">
                Clear all
              </button>
            ) : null}
          </div>
          <div className="px-5 [&_fieldset]:py-4 [&_label]:py-2">
            <FilterGroups values={{ themes: [], durations: picked }} themes={[]} durations={options} onToggle={(_, id) => toggle(id as Duration)} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
          <p aria-live="polite" className="text-[0.95rem] text-moss">
            <span className="font-semibold text-ink tabular-nums">{results.length}</span> {theme} {noun}
            {active ? ` · ${picked.map((d) => DURATION_LABEL[d]).join(" or ")}` : ""}
          </p>

          {results.length ? (
            <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 sm:gap-y-10 md:grid-cols-3 min-[85rem]:grid-cols-4">
              {results.map((listing) => (
                <li key={listing.id}>
                  <TourCard listing={listing} gallery rowOnPhone sizes="(min-width: 1360px) 17vw, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, (min-width: 640px) 45vw, 34vw" />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-start gap-4 rounded-xl bg-fog p-8">
              <p className="font-display text-[1.3rem] font-semibold">No {theme} tours of that length yet.</p>
              <button type="button" onClick={clear} className="cursor-pointer font-display font-semibold underline decoration-mandarin decoration-2 underline-offset-[6px]">
                Show all {tours.length} {theme} {tours.length === 1 ? "tour" : "tours"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
