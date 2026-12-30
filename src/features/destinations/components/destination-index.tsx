import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { destinationPath, destinationToursPath } from "@/content/destinations/slugs";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { HOME_CRUMB } from "@/features/breadcrumbs/breadcrumbs";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";
import type { DestinationCard } from "../server/destinations.service";
import { FULL_WIDTH, gapsOf } from "@/features/sections/components/added-sections";
import { LIST_PAGE_SLOTS } from "@/features/settings/list-page-slots";
import type { AddedSection } from "@/content/sections/schema";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

export const DESTINATIONS_HEADING = "Destinations";
export const DESTINATIONS_INTRO = "Pick a region to see its tours, things to do, attractions and cabs.";

/** /destinations/: every published destination as a card (same layout as the /tours/ list). */
/** `taxiLinks`: the "Our Taxi Service" strip (Admin → Site settings, 21 Dec 2026). */
export function DestinationIndex({ cards, taxiLinks = true, added }: { cards: DestinationCard[]; taxiLinks?: boolean; /** The sections staff added above and below the list (Admin → Site settings, 30 Dec 2026). */ added?: readonly AddedSection[] }) {
  const gap = gapsOf(added, LIST_PAGE_SLOTS);
  return (
    <PhotoTextScope data={cards}>
    <SiteShell section="/destinations/" taxiLinks={taxiLinks}>
      <section className="wrap pt-[calc(var(--header-h)+0.75rem)] pb-14 md:pt-[calc(var(--header-h)+1rem)] md:pb-18">
        <Breadcrumbs trail={[HOME_CRUMB]} current={DESTINATIONS_HEADING} className="mb-3" />
        <div className="relative mb-8 md:mb-10">
          <div
            aria-hidden="true"
            className="hero-fade pointer-events-none absolute -top-10 right-0 hidden aspect-square w-[min(36vw,420px)] overflow-clip rounded-full [--delay:200ms] md:block"
          >
            <div className="hero-orbit absolute inset-0 rounded-full border border-dashed border-ink/12 before:absolute before:inset-[12%] before:rounded-full before:border before:border-ink/8 after:absolute after:inset-[26%] after:rounded-full after:border after:border-ink/6">
              <span className="absolute top-[14.6%] left-[14.6%] size-2.5 -translate-1/2 rounded-full bg-mandarin" />
            </div>
          </div>
          <h1 className="hero-line relative font-display text-hero font-bold tracking-[-0.045em] uppercase [font-variation-settings:'opsz'_96]">
            <span>{DESTINATIONS_HEADING}</span>
          </h1>
          <p className="relative mt-5 max-w-xl text-[1.1rem] text-moss">{DESTINATIONS_INTRO}</p>
        </div>

        {gap("top", `${FULL_WIDTH} pb-12 md:pb-14`)}
        {cards.length ? (
          <ul className="grid w-full gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {cards.map((card) => (
              <li key={card.slug} data-motion="rise" className="min-w-0">
                <Card card={card} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="max-w-xl rounded-2xl border border-dashed border-ink/15 p-6 text-moss">
            Destination guides are on their way. Until then, see{" "}
            <Link href="/tours/" className="text-river underline decoration-mandarin underline-offset-4">
              all our tours
            </Link>
            .
          </p>
        )}
      </section>
      {gap("bottom", "pb-14 md:pb-18")}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${siteConfig.url}/` },
                { "@type": "ListItem", position: 2, name: DESTINATIONS_HEADING, item: `${siteConfig.url}/destinations/` },
              ],
            },
            {
              "@type": "ItemList",
              itemListElement: cards.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: `${siteConfig.url}${destinationPath(c.slug)}` })),
            },
          ],
        }}
      />
    </SiteShell>
    </PhotoTextScope>
  );
}

function Card({ card }: { card: DestinationCard }) {
  const href = destinationPath(card.slug);
  const facts = [plural(card.tourCount, "tour"), plural(card.attractionCount, "attraction")].filter(Boolean).join(" · ");
  return (
    <article className="group flex h-full flex-col">
      <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block aspect-square overflow-clip rounded-xl bg-river">
        <Image
          src={card.image.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 92vw"
          className="object-cover transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.02]"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-3 pt-5">
        <h2 className="font-display text-[1.6rem] leading-[1.08] font-semibold tracking-[-0.015em]">
          <Link href={href} className="decoration-mandarin decoration-2 underline-offset-4 hover:underline">
            {card.name}
          </Link>
        </h2>
        <p className="line-clamp-2 text-[0.98rem] leading-relaxed text-moss sm:min-h-[2lh]">{card.tagline}</p>
        {facts ? <p className="font-mono text-[0.8rem] text-moss tabular-nums">{facts}</p> : null}

        <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
          <Link
            href={href}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-mandarin px-4 py-2.5 font-display text-[0.95rem] font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
          >
            Explore
            <ArrowRightIcon className="text-[0.95rem]" />
          </Link>
          {card.tourCount ? (
            <Link
              href={destinationToursPath(card.slug)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-ink/20 px-4 py-2.5 font-display text-[0.95rem] font-semibold transition-colors hover:border-ink hover:bg-ink hover:text-fog"
            >
              Tours
              <ArrowUpRightIcon className="text-[0.95rem]" />
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}

const plural = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? "" : "s"}` : "");
