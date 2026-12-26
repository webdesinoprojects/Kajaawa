/**
 * The destination hub's content bands below the tour list. Server components;
 * nothing animates on scroll (the client asked for none).
 */
import type { HubReview } from "@/features/reviews/reviews.types";
import { BlurImage as Image } from "@/ui/blur-image";
import { RippleTile } from "@/features/tours/components/tour-card";
import Link from "next/link";
import type { Destination } from "@/content/destinations/schema";
import { attractionPath } from "@/content/destinations/slugs";
import { resolveSitePath } from "@/content/routes";
import { plural } from "@/features/experiences/format";
import { NearbyPanels } from "./nearby-panels";
import { ReviewList } from "./review-list";
import { RatingStars } from "@/features/experiences/components/rating-stars";
import { liveLinkTest } from "@/features/links/server/live-links";
import { liveAddressOf } from "@/features/links/live-address";
import { pagePhotos } from "@/features/links/server/page-photos";
import type { NearbyCard } from "./nearby-panels";
import { ArrowRightIcon, ArrowUpRightIcon, CarIcon, ChevronDownIcon, HeadsetIcon, ShieldCheckIcon, WalletIcon } from "@/ui/icons";

/** Section title, with an optional action on the right. */
export function SectionHead({ id, title, action }: { id: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="wrap flex items-end justify-between gap-4 md:gap-8">
      <h2 id={id} className="min-w-0 flex-1 font-display text-title font-bold tracking-[-0.03em]">
        {title}
      </h2>
      {action}
    </div>
  );
}

/* ---------------------------------------------------------------- Attractions */

/* ---------------------------------------------------------------- Attractions */

/** Photo tiles; each opens the attraction's page. Phones: a sideways swipe row. */
export function Attractions({ name, slug, attractions, action, title }: { name: string; slug: string; attractions: Destination["attractions"]; action?: React.ReactNode; title?: string }) {
  if (!attractions.length) return null;
  return (
    <section id="attractions" aria-labelledby="attractions-title" className="scroll-mt-28 md:scroll-mt-36 flex flex-col gap-10 py-12 md:py-16">
      <SectionHead id="attractions-title" title={title || `Top attractions in ${name}`} action={action} />
      <div className="sm:wrap">
      <ol className="scrollbar-none relative flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {attractions.map((a) => (
          <li key={a.name} className="group relative flex w-[60%] shrink-0 snap-start flex-col gap-4 sm:w-auto">
            <div className="relative aspect-square overflow-hidden rounded-xl bg-cloud">
              {a.badge ? <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-mandarin px-3 py-1 label text-ink">{a.badge}</span> : null}
              <Image src={a.image.src} alt={a.image.alt} fill sizes="(min-width: 1024px) 24vw, (min-width: 640px) 45vw, 60vw" className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Link href={attractionPath(slug, a.slug)} className="line-clamp-2 min-h-[2lh] font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em] after:absolute after:inset-0 focus-visible:outline-none group-has-focus-visible:underline">
                {a.name}
              </Link>
              <span className="truncate text-[0.85rem] font-medium text-mandarin">{a.place}</span>
              <span className="line-clamp-3 text-[0.92rem] leading-relaxed text-moss">{a.text}</span>
            </div>
          </li>
        ))}
      </ol>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- Reviews */

/** Dark band: the hub's overall score and a wall of short reviews. */
/** `reviews` come from Admin → Reviews, already newest first (destinationReviews). */
export function HubReviews({ name, rating, reviewCount, reviews, title }: { name: string; rating: number; reviewCount: number; reviews: HubReview[]; title?: string }) {
  if (!reviews.length) return null;
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-28 bg-river-deep py-12 text-fog md:scroll-mt-36 md:py-16">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="flex flex-col gap-6 lg:col-span-4">
          <h2 id="reviews-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {title ?? `What travellers say about ${name}`}
          </h2>
          {/* The average of the reviews listed here (never "0.0"). */}
          {reviewCount ? (
          <div className="flex items-end gap-4">
            <span className="font-display text-[clamp(3.5rem,7vw,5.5rem)] leading-[0.85] font-bold tracking-[-0.04em] tabular-nums">{rating.toFixed(1)}</span>
            <span className="flex flex-col gap-1.5 pb-1">
              <RatingStars value={rating} className="text-[1.1rem] [&>span:first-child]:text-fog/20 [&>span:last-child]:text-jade" />
              <span className="text-[0.9rem] text-fog/60">{plural(reviewCount, "review", "reviews")} from travellers</span>
            </span>
          </div>
          ) : null}
        </div>
        <ReviewList reviews={reviews} />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Itineraries */

/**
 * What an itinerary card shows (16 Dec 2026): a Travel Itineraries blog post's cover,
 * title, summary and day plan, and the post's address for its "Read full blog" button.
 */
export type ItineraryCardData = {
  title: string;
  summary: string;
  image: { src: string; alt: string } | null;
  plan: { title: string; places: string[] }[];
  href: string;
};

/** Days shown on a closed itinerary card; the rest sit behind "+N more days". */
const DAYS_SHOWN = 2;

/** A trip plan: photo, "Meghalaya in 3 days", then what to see each day, and "Read full blog". Not a package, so no price. */
export function ItineraryCard({ itinerary }: { itinerary: ItineraryCardData }) {
  const more = itinerary.plan.length - DAYS_SHOWN;
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl bg-cloud">
      <div className="relative aspect-[16/10] overflow-hidden short:aspect-[21/9]">
        {itinerary.image ? (
          <Image src={itinerary.image.src} alt={itinerary.image.alt} fill sizes="(min-width: 640px) 640px, 90vw" className="object-cover" />
        ) : (
          <RippleTile />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5 short:gap-3 short:p-4">
        <div className="flex flex-col gap-1.5 short:gap-1">
          <h3 className="line-clamp-2 min-h-[2lh] font-display text-[1.15rem] leading-snug font-semibold tracking-[-0.01em]">{itinerary.title}</h3>
          <p className="line-clamp-2 min-h-[2lh] text-[0.88rem] leading-relaxed text-moss short:line-clamp-2 short:min-h-[2lh]">{itinerary.summary}</p>
        </div>
        <div className="flex flex-col gap-3 border-t border-ink/10 pt-4 short:pt-3">
          <ol className="flex flex-col gap-3">
            {itinerary.plan.slice(0, DAYS_SHOWN).map((day, i) => (
              <ItineraryDay key={i} day={day} number={i + 1} oneLine />
            ))}
          </ol>
          {more > 0 ? (
            // A native disclosure: no script, and every day stays in the page for search engines.
            <details className="group/days">
              <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-full border border-ink/15 px-4 text-[0.85rem] font-semibold transition-colors hover:border-ink [&::-webkit-details-marker]:hidden">
                <span className="group-open/days:hidden">+{plural(more, "more day", "more days")}</span>
                <span className="hidden group-open/days:inline">Show less</span>
                <ChevronDownIcon className="transition-transform duration-300 group-open/days:rotate-180" />
              </summary>
              <ol start={DAYS_SHOWN + 1} className="flex flex-col gap-3 pt-3">
                {itinerary.plan.slice(DAYS_SHOWN).map((day, i) => (
                  <ItineraryDay key={i} day={day} number={DAYS_SHOWN + i + 1} />
                ))}
              </ol>
            </details>
          ) : null}
        </div>
        {/* The full write-up is the blog post. Sits at the card's foot, so buttons line up along the row. */}
        <Link
          href={itinerary.href}
          className="group mt-auto inline-flex items-center gap-1.5 self-start pt-1 font-display text-[0.95rem] font-semibold underline decoration-mandarin decoration-2 underline-offset-[6px]"
        >
          Read full blog
          <span className="sr-only">: {itinerary.title}</span>
          <ArrowRightIcon className="transition-transform duration-300 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}

/** One day of a plan. `oneLine`: cut long text, so closed cards all stand the same height. */
function ItineraryDay({ day, number, oneLine = false }: { day: ItineraryCardData["plan"][number]; number: number; oneLine?: boolean }) {
  const cut = oneLine ? "truncate" : "";
  return (
    <li className="flex gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-river font-mono text-[0.72rem] font-semibold text-jade">D{number}</span>
      <span className="flex min-w-0 flex-col">
        <span className={`text-[0.92rem] font-semibold ${cut}`}>{day.title}</span>
        <span className={`text-[0.82rem] text-moss ${cut}`}>{day.places.join(" · ")}</span>
      </span>
    </li>
  );
}

/* --------------------------------------------------------------------- Guides */

/** Travel-guide article teasers. The articles are not written yet, so these are not links. */
export function GuideCard({ guide }: { guide: Destination["guides"][number] }) {
  return (
    <article className="flex h-full flex-col gap-4">
      <div className="relative aspect-[16/11] overflow-hidden rounded-xl bg-cloud">
        <Image src={guide.image.src} alt={guide.image.alt} fill sizes="(min-width: 640px) 336px, 78vw" className="object-cover" />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="line-clamp-2 min-h-[2lh] font-display text-[1.15rem] leading-snug font-semibold tracking-[-0.01em]">{guide.title}</h3>
        <span className="flex items-center gap-2 text-[0.85rem] text-moss">
          <span className="font-medium text-mandarin">{guide.tag}</span>
          <span aria-hidden="true">·</span>
          <span>{guide.minutes} min read</span>
        </span>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------ FAQ + callback */

export function FaqWithCallback({ title, faqs, callback }: { title: string; faqs: Destination["faqs"]; callback: Destination["callback"] }) {
  if (!faqs.length && !callback) return null;
  return (
    <section aria-labelledby="faq-title" className="py-12 md:py-16">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="flex flex-col gap-8 lg:col-span-8">
          <h2 id="faq-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {title}
          </h2>
          <div className="flex flex-col">
            {faqs.map((f) => (
              <details key={f.question} className="group border-t border-ink/12 last:border-b">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-[1.08rem] font-medium [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <span aria-hidden="true" className="relative grid size-9 shrink-0 place-items-center rounded-full border border-ink/20 transition-colors group-open:bg-ink group-open:text-fog">
                    <span className="absolute h-px w-3.5 bg-current" />
                    <span className="absolute h-3.5 w-px bg-current transition-transform duration-500 ease-out-expo group-open:rotate-90" />
                  </span>
                </summary>
                <p className="max-w-[68ch] pb-6 leading-relaxed text-ink/85">{f.answer}</p>
              </details>
            ))}
          </div>
        </div>

        {callback ? (
          <aside className="lg:col-span-4">
            <div className="relative flex flex-col gap-6 overflow-hidden rounded-xl bg-river p-7 text-fog lg:sticky lg:top-48">
              <span className="grid size-12 place-items-center rounded-full bg-jade text-xl text-river-deep">
                <HeadsetIcon />
              </span>
              <p className="font-display text-[1.5rem] leading-[1.1] font-bold tracking-[-0.02em]">{callback.title}</p>
              <p className="leading-relaxed text-fog/80">{callback.text}</p>
              <a
                href="#enquiry"
                className="group inline-flex items-center justify-between gap-3 self-start rounded-full bg-mandarin py-2 pr-2 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
              >
                {callback.cta}
                <span className="grid size-9 place-items-center rounded-full bg-fog text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5">
                  <ArrowRightIcon />
                </span>
              </a>
            </div>
          </aside>
        ) : null}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------- Nearby */

/**
 * Nearby places. Desktop: a row of tall photo panels; the one you point at (or
 * tab to) opens wide and shows its line. Phones: a plain list with thumbnails.
 */
export async function Nearby({
  nearby: all,
  title = "Explore tours nearby",
  variant = "panels",
  destinationsOnly = false,
}: {
  nearby: Destination["nearby"];
  title?: string;
  /** "arches": the tour page's original cards. */
  variant?: "panels" | "arches";
  /** A destination's main page: only cards that open a destination show (client decision, 18 Dec 2026). */
  destinationsOnly?: boolean;
}) {
  // Each card shows the photo of the page it opens (client decision, 18 Dec 2026): a
  // destination's first big photo, a tour's card photo… A card whose page isn't live or has no
  // photo is left out; with none left the whole band goes.
  const [isLive, photos] = await Promise.all([liveLinkTest(), pagePhotos()]);
  // On a Tours, Things to do… page the card opens that same page of the other destination; while
  // that one is empty (26 Dec 2026), its main page instead.
  const toOpenPage = (href: string) => (isLive(href) ? href : (/^\/destinations\/[a-z0-9-]+\//.exec(liveAddressOf(href) ?? "")?.[0] ?? href));
  const nearby: NearbyCard[] = all.map((n) => ({ ...n, href: toOpenPage(n.href) })).flatMap((n) => {
    const address = liveAddressOf(n.href) ?? "";
    if (destinationsOnly && !/^\/destinations\/[a-z0-9-]+\/$/.test(address)) return [];
    const image = photos.get(address);
    return image && isLive(n.href) ? [{ name: n.name, text: n.text, href: n.href, image }] : [];
  });
  if (!nearby.length) return null;
  if (variant === "arches") return <NearbyArches nearby={nearby} title={title} />;
  return (
    <section aria-labelledby="nearby-title" className="flex flex-col gap-10 py-12 md:py-16">
      <SectionHead id="nearby-title" title={title} />
      <div className="wrap">
        {/* Phones and tablets: list. */}
        <ul className="flex flex-col border-b border-ink/12 lg:hidden">
          {nearby.map((n) => (
            <li key={n.name} className="border-t border-ink/12">
              <a href={resolveSitePath(n.href)} className="group flex items-center gap-4 py-4">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-cloud">
                  <Image src={n.image.src} alt="" fill sizes="64px" className="object-cover" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-display text-[1.1rem] font-semibold tracking-[-0.01em]">{n.name}</span>
                  <span className="truncate text-[0.88rem] text-moss">{n.text}</span>
                </span>
                <span className="grid size-10 shrink-0 place-items-center rounded-full border border-ink/15 transition-colors group-hover:bg-ink group-hover:text-fog">
                  <ArrowUpRightIcon />
                </span>
              </a>
            </li>
          ))}
        </ul>

        {/* Desktop: panels that open on hover / focus. */}
        <NearbyPanels nearby={nearby.map((n) => ({ ...n, href: resolveSitePath(n.href) }))} />
      </div>
    </section>
  );
}

/** The tour page's nearby band: arch-topped photo cards. */
function NearbyArches({ nearby, title }: { nearby: NearbyCard[]; title: string }) {
  if (!nearby.length) return null;
  return (
    <section aria-labelledby="nearby-title" className="flex flex-col gap-10 py-12 md:py-16">
      <SectionHead id="nearby-title" title={title} />
      <div className="md:wrap">
      <ul className="scrollbar-none relative flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:grid md:grid-cols-5 md:overflow-visible md:px-0 md:pb-0">
        {nearby.map((n) => (
          <li key={n.name} className="w-[58%] shrink-0 snap-start md:w-auto">
            <a href={resolveSitePath(n.href)} className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-cloud">
              <Image src={n.image.src} alt={n.image.alt} fill sizes="(min-width: 768px) 19vw, 58vw" className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/85 via-river-deep/10 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 text-fog">
                <span className="flex items-center justify-between gap-2 font-display text-[1.2rem] font-semibold">
                  {n.name}
                  <ArrowUpRightIcon className="shrink-0 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
                </span>
                <span className="text-[0.82rem] text-fog/75">{n.text}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------ Why */

const WHY_ICONS = [HeadsetIcon, CarIcon, WalletIcon, ShieldCheckIcon];

export function WhyChoose({ why, title = "Planned by people who live here", id }: { why: Destination["why"]; title?: string; id?: string }) {
  if (!why.length) return null;
  return (
    <section id={id} aria-labelledby="why-title" className="scroll-mt-24 bg-cloud py-12 md:py-16">
      <div className="flex flex-col gap-12">
        <SectionHead id="why-title" title={title} />
        <div className="sm:wrap">
        <ul className="scrollbar-none relative flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-10 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
          {why.map((w, i) => {
            const Icon = WHY_ICONS[i % WHY_ICONS.length]!;
            return (
              <li key={w.title} className="flex w-[72%] shrink-0 snap-start flex-col gap-4 rounded-[1.5rem] bg-fog p-6 sm:w-auto sm:rounded-none sm:border-t sm:border-ink/15 sm:bg-transparent sm:p-0 sm:pt-6">
                <span className="grid size-12 place-items-center rounded-full bg-river text-xl text-jade">
                  <Icon />
                </span>
                <span className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">{w.title}</span>
                <span className="leading-relaxed text-moss">{w.text}</span>
              </li>
            );
          })}
        </ul>
        </div>
      </div>
    </section>
  );
}
