"use client";

/**
 * "<Destination> tourist places": every attraction as a numbered card (photo
 * gallery, short text, "See available experiences"), with sticky multi-select
 * theme chips that show a count each. Picked chips move to the front; tap again
 * or Clear to unpick. Nothing changes in the URL. 32 at a time, then "See more".
 */
import Link from "next/link";
import { useRef, useState } from "react";
import { BlurImage as Image } from "@/ui/blur-image";
import type { Destination } from "@/content/destinations/schema";
import { attractionPath, destinationPlacesThemePath } from "@/content/destinations/slugs";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CrossIcon } from "@/ui/icons";
import { PhotoDots } from "./photo-dots";

const PAGE = 32;

type Props = {
  name: string;
  attractions: Destination["attractions"];
  themes: Destination["attractionThemes"];
  /** The destination's address: each card links to its attraction's page (attractionPath). */
  destinationSlug: string;
  /** The themes that have their own page here (Theme pages tab, 21 Dec 2026): picking them leads there. */
  themePages?: readonly string[];
};

export function PlacesBrowser({ name, attractions, themes, destinationSlug, themePages = [] }: Props) {
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const top = useRef<HTMLDivElement>(null);
  const chipRow = useRef<HTMLUListElement>(null);

  const options = themes
    .map((t) => ({ ...t, count: attractions.filter((a) => a.themes.includes(t.id)).length }))
    .filter((t) => t.count > 0);
  const chips = [...picked.map((id) => options.find((o) => o.id === id)!).filter(Boolean), ...options.filter((o) => !picked.includes(o.id))];
  const results = picked.length ? attractions.filter((a) => a.themes.some((t) => picked.includes(t))) : attractions;
  const shown = results.slice(0, limit);
  // With themes picked that all have their own page, a link to each picked theme's page (in the
  // order picked), like the Tours page (21 Dec 2026), in place of "See more". Unlike the Tours page
  // it shows even when every place fits here, so the theme pages can always be reached.
  const linked = picked.length > 0 && picked.every((id) => themePages.includes(id));
  const seeAll =
    linked
      ? picked.flatMap((id) => {
          const theme = options.find((o) => o.id === id);
          return theme ? [{ id, count: theme.count, label: theme.label.toLowerCase(), href: destinationPlacesThemePath(destinationSlug, id) }] : [];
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
            <ul ref={chipRow} aria-label={`Filter places in ${name}`} className="scrollbar-none flex min-w-0 flex-1 gap-2 overflow-x-auto">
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
                      <span aria-hidden="true" className="grid size-4 place-items-center rounded-full border border-ink/30 text-[0.6rem] text-transparent transition-colors group-aria-pressed:border-jade group-aria-pressed:bg-jade group-aria-pressed:text-river-deep">
                        <CheckIcon />
                      </span>
                      {c.label} <span className="font-mono text-[0.75rem] opacity-60">({c.count})</span>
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
          <span className="font-semibold text-ink tabular-nums">{results.length}</span> {results.length === 1 ? "place" : "places"}
          {picked.length ? "" : ` in ${name}`}
        </p>
        <ol className="grid grid-cols-1 gap-x-3 gap-y-10 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-4">
          {shown.map((a, i) => (
            <li key={a.name}>
              <PlaceCard place={a} number={i + 1} href={attractionPath(destinationSlug, a.slug)} />
            </li>
          ))}
        </ol>
        {seeAll.length ? (
          <ul className="flex flex-wrap justify-center gap-3">
            {seeAll.map((t) => (
              <li key={t.id}>
                <Link
                  href={t.href}
                  className="group inline-flex items-center gap-3 rounded-full border border-ink/20 py-2 pr-2 pl-6 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
                >
                  See all {t.count} {t.count === 1 ? "place" : "places"}: {t.label}
                  <span className="grid size-8 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:bg-mandarin group-hover:text-ink">
                    <ArrowRightIcon />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : results.length > shown.length ? (
          <button
            type="button"
            onClick={() => setLimit((n) => n + PAGE)}
            className="mx-auto inline-flex cursor-pointer items-center rounded-full border border-ink/20 px-7 py-3 font-display font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
          >
            See more
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** One place: number and name, photo gallery (swipe / dots), text, "See available experiences". The whole card is the link. */
function PlaceCard({ place, number, href }: { place: Destination["attractions"][number]; number: number; href: string }) {
  const photos = [place.image, ...place.images];
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const go = (i: number) => {
    const el = strip.current;
    if (!el) return;
    const next = (i + photos.length) % photos.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  return (
    <article className="group/card relative flex h-full flex-col gap-2.5 short:gap-2">
      <div className="relative order-2 aspect-[4/3] overflow-hidden rounded-xl bg-cloud sm:order-1 short:aspect-[16/9]">
        <div
          ref={strip}
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
            if (i !== index) setIndex(i);
          }}
          className={`scrollbar-none absolute inset-0 z-[6] flex ${photos.length > 1 ? "snap-x snap-mandatory overflow-x-auto overscroll-x-contain" : "overflow-clip"}`}
        >
          {photos.map((p, i) => (
            <Link key={p.src} href={href} tabIndex={-1} aria-hidden="true" draggable={false} className="relative block h-full w-full shrink-0 snap-center snap-always">
              <Image src={p.src} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 32vw, 92vw" loading={i <= index + 1 ? "eager" : "lazy"} className="object-cover transition-[scale] duration-700 ease-out-expo group-hover/card:scale-[1.04]" />
            </Link>
          ))}
        </div>
        {photos.length > 1 ? (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-[7] h-1/3 bg-gradient-to-t from-river-deep/45 to-transparent" />
            <span className="absolute inset-x-0 bottom-2.5 z-20 flex justify-center sm:bottom-3">
              <PhotoDots count={photos.length} index={index} onGo={go} />
            </span>
            <span className="pointer-events-none absolute inset-x-2.5 top-1/2 z-20 hidden -translate-y-1/2 justify-between opacity-0 transition-opacity duration-300 group-hover/card:opacity-100 md:flex">
              <button
                type="button"
                aria-label="Previous photo"
                onClick={(e) => {
                  e.stopPropagation();
                  go(index - 1);
                }}
                className="pointer-events-auto grid size-8 cursor-pointer place-items-center rounded-full bg-fog/90 text-ink backdrop-blur transition-colors hover:bg-fog"
              >
                <ArrowLeftIcon />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={(e) => {
                  e.stopPropagation();
                  go(index + 1);
                }}
                className="pointer-events-auto grid size-8 cursor-pointer place-items-center rounded-full bg-fog/90 text-ink backdrop-blur transition-colors hover:bg-fog"
              >
                <ArrowRightIcon />
              </button>
            </span>
          </>
        ) : null}
      </div>
      <h3 className="order-1 line-clamp-2 font-display text-[0.98rem] leading-snug font-semibold tracking-[-0.01em] sm:order-2 sm:min-h-[2lh] sm:text-[1.05rem]">
        <span className="font-mono text-[0.95rem] text-river tabular-nums">{number}.</span>{" "}
        <Link href={href} className="after:absolute after:inset-0 after:z-[5] focus-visible:outline-none group-has-focus-visible/card:underline">
          {place.name}
        </Link>
      </h3>
      <p className="order-3 line-clamp-3 text-[0.85rem] leading-relaxed text-moss sm:text-[0.9rem]">{place.text}</p>
      <span className="order-4 mt-auto inline-flex items-center gap-1.5 self-start rounded-full bg-cloud px-3.5 py-2 font-display text-[0.82rem] font-semibold sm:gap-2 sm:px-4 sm:py-2.5 sm:text-[0.9rem] transition-colors group-hover/card:bg-ink group-hover/card:text-fog">
        See details
        <ArrowRightIcon className="transition-transform duration-500 ease-out-expo group-hover/card:translate-x-1" />
      </span>
    </article>
  );
}
