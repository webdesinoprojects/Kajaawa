import { siteConfig } from "@/config/site";
import { resolveSitePath } from "@/content/routes";
import { archiveLabels, tourArchive } from "@/content/tour-archive";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { HOME_CRUMB } from "@/features/breadcrumbs/breadcrumbs";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { JsonLd } from "@/ui/json-ld";
import { getToursIndexSettings } from "@/features/settings/server/settings.service";
import { ArchiveCard } from "./archive-card";
import { listTourCards } from "../server/tours.service";
import { ArchiveGrid } from "./archive-grid";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { listTourDestinationCards } from "@/features/destinations/server/destinations.service";
import { gapsOf } from "@/features/sections/components/added-sections";
import { TOURS_LIST_SLOTS } from "@/features/settings/list-page-slots";
import { TourDestinationsRow } from "./tour-destinations-row";

/**
 * "Our Tours" listing — at /tours/ and in its admin preview (the old /tours/page/<n>/ addresses go to
 * /tours/). First a row of destination cards, each opening that destination's Tours page,
 * then every tour (client request, 16 Dec 2026).
 */
export async function TourArchiveView() {
  const { perPage, loadMoreLabel } = tourArchive;
  const { heading, destinations, taxiLinks, added } = await getToursIndexSettings();
  // The sections staff added above and below the list (30 Dec 2026).
  const gap = gapsOf(added, TOURS_LIST_SLOTS, { className: "pb-14 md:pb-18" });
  const [cards, destinationCards] = await Promise.all([listTourCards(), listTourDestinationCards(destinations.order)]);

  return (
    <PhotoTextScope data={[cards, destinationCards]}>
    <SiteShell section="/tours/" taxiLinks={taxiLinks ?? true}>
      {/* The destination cards row lays out its own page margins (Rail), so it sits outside the
          section below; with it, its title is the page's heading. */}
      {/* Home › Tours (client request, 21 Dec 2026). */}
      <Breadcrumbs trail={[HOME_CRUMB]} current="Tours" className="wrap pt-[calc(var(--header-h)+0.75rem)] pb-3 md:pt-[calc(var(--header-h)+1rem)]" />
      {destinationCards.length ? (
        <div>
          <TourDestinationsRow cards={destinationCards} title={destinations.title} text={destinations.text || undefined} />
        </div>
      ) : null}
      {gap("destinations")}
      <section id="all-tours" className="wrap scroll-mt-28 pb-14 md:pb-18">
        {/* With destination cards, their title is the page's heading and "OUR TOURS" isn't shown
            (client request, 16 Dec 2026); without them, the page keeps its own heading. */}
        {destinationCards.length ? null : (
          <div className="relative mb-6 md:mb-8">
            <div
              aria-hidden="true"
              className="hero-fade pointer-events-none absolute -top-10 right-0 hidden aspect-square w-[min(36vw,420px)] overflow-clip rounded-full [--delay:200ms] md:block"
            >
              <div className="hero-orbit absolute inset-0 rounded-full border border-dashed border-ink/12 before:absolute before:inset-[12%] before:rounded-full before:border before:border-ink/8 after:absolute after:inset-[26%] after:rounded-full after:border after:border-ink/6">
                <span className="absolute top-[14.6%] left-[14.6%] size-2.5 -translate-1/2 rounded-full bg-mandarin" />
              </div>
            </div>
            <h1 className="hero-line relative font-display text-[clamp(1.9rem,3.8vw,3.5rem)] leading-[0.95] font-bold tracking-[-0.045em] uppercase [font-variation-settings:'opsz'_96]">
              <span>{heading}</span>
            </h1>
          </div>
        )}

        {/* Only with destination cards above: without them the page heading already names the list. */}
        {destinationCards.length ? (
          <h2 className="mb-6 font-display text-title font-bold tracking-[-0.03em] md:mb-8">{destinations.allTitle}</h2>
        ) : null}
        <ArchiveGrid
          perPage={perPage}
          loadMoreLabel={loadMoreLabel}
          cards={cards.map((card) => (
            <ArchiveCard key={card.slug} card={card} href={resolveSitePath(card.href)} labels={archiveLabels} />
          ))}
        />
      </section>
      {gap("all")}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${siteConfig.url}/` },
            { "@type": "ListItem", position: 2, name: "Tours", item: `${siteConfig.url}/tours/` },
          ],
        }}
      />
    </SiteShell>
    </PhotoTextScope>
  );
}
