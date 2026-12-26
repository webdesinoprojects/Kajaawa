/**
 * Hub opener: a near full-screen stage (film or photo sequence) with the
 * destination's name set huge over it, the tagline and the two ways in.
 * Below it, the hub's numbers in one row and the intro with "Read more".
 * Entrance is load-time only (CSS); nothing animates on scroll.
 */
import Link from "next/link";
import type { Destination } from "@/content/destinations/schema";
import { formatPrice } from "@/features/experiences/format";
import { ReadMore } from "@/features/experiences/components/read-more";
import { SmoothAnchor } from "@/features/experiences/components/smooth-anchor";
import { ArrowRightIcon, StarIcon } from "@/ui/icons";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { HeroStage } from "./hero-stage";

export type HubStats = {
  /** What the numbers count: the destination's tours, or the things to do on its Things to do page. */
  kind: "tours" | "things";
  /** How many tours (or things to do). */
  tours: number;
  rating: number;
  reviews: number;
  minDays: number;
  maxDays: number;
  fromPrice: number;
  fromUnit: string;
};

/** One number under the photos with its label (the Attractions page's first number counts its places). */
export type HeroFigure = { value: string; label: string };

/** A breadcrumb step; without `href` it is plain text (no page there yet). */
export type Crumb = { label: string; href?: string };

export function DestinationHero({
  destination,
  crumbs,
  stats,
  toursHref,
  current,
  tabs,
  title,
  tagline,
  cta = "Browse all tours",
  intro,
  summary = true,
  first,
  photo,
}: {
  destination: Destination;
  crumbs: Crumb[];
  stats: HubStats;
  /** Replaces the first number ("87 tours to choose from"); the rating, days and price stay. */
  first?: HeroFigure;
  /** "#tours" scrolls to the list on this page; a path opens another page. */
  toursHref: string;
  /** Last breadcrumb (defaults to the destination's name). */
  current?: string;
  /** The destination's tabs (glass bar), shown at the foot of the stage. */
  tabs?: React.ReactNode;
  /** Page title (the h1) when it is not just the destination's name, e.g. "Things to do in Meghalaya". */
  title?: string;
  /** The line under the title (defaults to the destination's own). */
  tagline?: string;
  /** Label of the main button (it goes to `toursHref`). */
  cta?: string;
  /** Intro paragraphs under the numbers (defaults to the destination's own). */
  intro?: string[];
  /** The numbers and intro under the stage. Off where the page shows them further down (`HeroSummary`). */
  summary?: boolean;
  /** One photo instead of the destination's film and slideshow (the Tours page, 15 Dec 2026). */
  photo?: { src: string; alt: string };
}) {
  const { name, hero } = destination;

  return (
    <section
      aria-labelledby="destination-title"
      className="pt-[calc(var(--header-h)+0.75rem)] md:pt-[calc(var(--header-h)+1rem)]"
    >
      <Breadcrumbs trail={crumbs} current={current ?? name} className="wrap pb-3" />
      <div className="mx-auto max-w-[1840px] px-2 md:px-4">
        <HeroStage slides={photo ? [photo] : hero.images} video={photo ? undefined : hero.video}>
          <div className="flex flex-col gap-6 md:gap-8">
            <h1
              id="destination-title"
              className="-ml-[0.04em] font-display text-[clamp(2.4rem,6vw,5rem)] leading-[0.82] font-bold tracking-[-0.05em] [font-variation-settings:'opsz'_96]"
            >
              <span className="hero-line">
                <span
                  className={
                    title
                      ? "text-[clamp(2rem,4.2vw,3.75rem)] leading-[0.9] tracking-[-0.045em]"
                      : undefined
                  }
                >
                  {title ?? name}
                </span>
              </span>
            </h1>

            <p className="hero-fade max-w-[34ch] font-display text-[clamp(1.1rem,1.7vw,1.5rem)] leading-[1.3] font-medium text-fog/90 [--delay:520ms]">
              {tagline || hero.tagline}
            </p>

            <div className="hero-fade flex flex-wrap items-center gap-3 [--delay:680ms]">
              {toursHref.startsWith("#") ? (
                <SmoothAnchor
                  href={toursHref as `#${string}`}
                  className="group inline-flex items-center gap-3 rounded-full bg-mandarin py-2 pr-2 pl-6 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
                >
                  {cta}
                  <span className="grid size-10 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                    <ArrowRightIcon />
                  </span>
                </SmoothAnchor>
              ) : (
                <Link
                  href={toursHref}
                  className="group inline-flex items-center gap-3 rounded-full bg-mandarin py-2 pr-2 pl-6 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
                >
                  {cta}
                  <span className="grid size-10 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                    <ArrowRightIcon />
                  </span>
                </Link>
              )}
              <a
                href="#enquiry"
                className="inline-flex items-center rounded-full border border-fog/40 px-6 py-[0.95rem] font-display font-semibold text-fog backdrop-blur-sm transition-colors hover:bg-fog hover:text-ink"
              >
                Talk to a local expert
              </a>
            </div>
            {tabs ? (
              <div className="hero-fade w-full pt-2 [--delay:820ms]">
                {tabs}
              </div>
            ) : null}
          </div>
        </HeroStage>
      </div>

      {summary ? (
        <HeroSummary destination={destination} stats={stats} intro={intro} first={first} />
      ) : null}
    </section>
  );
}

/** The hub in numbers and its intro, with "Read more". Under the stage by default; some pages place it lower. */
export function HeroSummary({
  destination,
  stats,
  intro,
  className = "pt-14 md:pt-12",
  first,
}: {
  destination: Destination;
  stats: HubStats;
  intro?: string[];
  /** Shown instead of the first number when given. */
  first?: HeroFigure;
  className?: string;
}) {
  const { hero } = destination;
  const things = stats.kind === "things";
  const days =
    stats.minDays === stats.maxDays
      ? `${stats.maxDays} days`
      : `${stats.minDays}–${stats.maxDays} days`;
  return (
    <div className={`wrap grid gap-12 lg:grid-cols-12 lg:gap-10 ${className}`}>
      {/* The hub in numbers. */}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 self-start lg:col-span-5">
        {first ? (
          <Stat value={first.value} label={first.label} />
        ) : (
          <Stat value={String(stats.tours)} label={things ? "things to do to choose from" : "tours to choose from"} />
        )}
        {/* No reviews on this page: no rating, rather than "0.0". */}
        {stats.reviews ? (
          <Stat
            value={
              <span className="inline-flex items-center gap-2">
                {stats.rating.toFixed(1)}
                <StarIcon className="text-[0.55em] text-mandarin" />
              </span>
            }
            label={`from ${stats.reviews.toLocaleString("en-IN")} ${stats.reviews === 1 ? "review" : "reviews"}`}
          />
        ) : null}
        {/* Both come from the tours: with none, no "0 days" or "Price on request" (26 Dec 2026). */}
        {stats.tours ? (
          <>
            <Stat value={days} label={things ? "from a few hours to a few days" : "from a few hours to a full loop"} />
            <Stat
              value={formatPrice(stats.fromPrice)}
              label={stats.fromPrice > 0 ? `lowest price, ${stats.fromUnit}` : "ask us for a quote"}
            />
          </>
        ) : null}
      </dl>

      <div className="lg:col-span-7">
        <ReadMore
          lines={5}
          className="flex max-w-[68ch] flex-col gap-4 text-[1.05rem] leading-relaxed text-ink/85"
        >
          {(intro ?? hero.intro).map((p) => (
            <p key={p}>{p}</p>
          ))}
        </ReadMore>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-ink/15 pt-4">
      <dt className="sr-only">{label}</dt>
      <dd className="font-display text-[clamp(2rem,3.4vw,3rem)] leading-none font-bold tracking-[-0.035em] tabular-nums">
        {value}
      </dd>
      <dd aria-hidden="true" className="text-[0.9rem] text-moss">
        {label}
      </dd>
    </div>
  );
}
