import Link from "next/link";
import type { ReactNode } from "react";
import { siteConfig } from "@/config/site";
import { destinationSectionPath, type DestinationSection } from "@/content/destinations/slugs";
import type { DestinationIndexSettings } from "@/content/settings/schema";
import { breadcrumbLd, HOME_CRUMB } from "@/features/breadcrumbs/breadcrumbs";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { gapsOf } from "@/features/sections/components/added-sections";
import { DESTINATION_LIST_SLOTS } from "@/features/settings/list-page-slots";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { ArchiveGrid } from "@/features/tours/components/archive-grid";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { JsonLd } from "@/ui/json-ld";
import type { DestinationCountCard } from "../server/destinations.service";
import { DestinationCardsRow } from "./destination-cards-row";

/** Three full rows of four on computers. */
const PER_PAGE = 12;

/**
 * The page listing everything of one kind (/attractions/, /things-to-do/; client request, 31 Dec
 * 2026), laid out like /tours/: a row of destination cards, each opening that destination's own
 * page of them, then every one once. Also drawn by the admin's live preview.
 */
export function DestinationArchive({
  path,
  name,
  settings,
  destinations,
  section,
  unit,
  items,
  columns,
  empty,
  photos,
}: {
  path: string;
  /** Its name in the breadcrumb. */
  name: string;
  settings: DestinationIndexSettings;
  destinations: readonly DestinationCountCard[];
  /** The page of a destination its card opens. */
  section: DestinationSection;
  /** What a card counts: ["place", "places"]. */
  unit: readonly [one: string, many: string];
  items: readonly { id: string; name: string; href: string; card: ReactNode }[];
  /** The grid's columns and gaps. */
  columns: string;
  /** Shown while nothing is published, before "see our destinations". */
  empty: string;
  /** What the page's photos come from, for their descriptions. */
  photos: unknown;
}) {
  const { destinations: text, taxiLinks, added } = settings;
  // The sections staff added above and below the list.
  const gap = gapsOf(added, DESTINATION_LIST_SLOTS, { className: "pb-14 md:pb-18" });
  const url = `${siteConfig.url}${path}`;

  return (
    <PhotoTextScope data={[destinations, photos]}>
      <SiteShell section="" taxiLinks={taxiLinks ?? true}>
        <Breadcrumbs trail={[HOME_CRUMB]} current={name} className="wrap pt-[calc(var(--header-h)+0.75rem)] pb-3 md:pt-[calc(var(--header-h)+1rem)]" />
        {items.length ? (
          <DestinationCardsRow
            id="destination-cards-title"
            title={text.title}
            text={text.text || undefined}
            cards={destinations.map((d) => ({
              slug: d.slug,
              name: d.name,
              image: d.image,
              href: destinationSectionPath(d.slug, section),
              count: `${d.count} ${d.count === 1 ? unit[0] : unit[1]}`,
            }))}
          />
        ) : (
          // Visitors get a 404 while nothing is published (src/proxy.ts); staff can see this in the preview.
          <div className="wrap flex flex-col gap-4 pb-14 md:pb-18">
            <h1 className="font-display text-title font-bold tracking-[-0.03em]">{text.title}</h1>
            <p className="max-w-xl text-moss">
              {empty} Until then, see{" "}
              <Link href="/destinations/" className="text-river underline decoration-mandarin underline-offset-4">
                our destinations
              </Link>
              .
            </p>
          </div>
        )}
        {gap("destinations")}
        {items.length ? (
          <section id="all-items" aria-labelledby="all-items-title" className="wrap scroll-mt-28 pb-14 md:pb-18">
            <h2 id="all-items-title" className="mb-6 font-display text-title font-bold tracking-[-0.03em] md:mb-8">
              {text.allTitle}
            </h2>
            <ArchiveGrid perPage={PER_PAGE} loadMoreLabel="Load More" columns={columns} cards={items.map((i) => i.card)} />
          </section>
        ) : null}
        {gap("all")}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              breadcrumbLd([HOME_CRUMB], { label: name, url }),
              { "@type": "ItemList", url, itemListElement: items.map((i, n) => ({ "@type": "ListItem", position: n + 1, name: i.name, url: `${siteConfig.url}${i.href}` })) },
            ],
          }}
        />
      </SiteShell>
    </PhotoTextScope>
  );
}
