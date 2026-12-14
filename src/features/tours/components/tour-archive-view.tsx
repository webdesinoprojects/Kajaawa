import { siteConfig } from "@/config/site";
import { resolveSitePath } from "@/content/routes";
import { archiveLabels, tourArchive } from "@/content/tour-archive";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { getToursIndexSettings } from "@/features/settings/server/settings.service";
import { ArchiveCard } from "./archive-card";
import { listTourCards } from "../server/tours.service";
import { ArchiveGrid } from "./archive-grid";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/** "Our Tours" listing — shared by /tours/ and the /tours/page/<n>/ URLs (which repeat it, as on the live site). */
export async function TourArchiveView() {
  const { perPage, loadMoreLabel } = tourArchive;
  const { heading } = await getToursIndexSettings();
  const cards = await listTourCards();

  return (
    <PhotoTextScope data={cards}>
    <SiteShell section="/tours/" taxiLinks>
      <section className="wrap pt-[calc(var(--header-h)+1.5rem)] pb-14 md:pt-[calc(var(--header-h)+2.5rem)] md:pb-18">
        <div className="relative mb-6 md:mb-8">
          <div
            aria-hidden="true"
            className="hero-fade pointer-events-none absolute -top-10 right-0 hidden aspect-square w-[min(36vw,420px)] overflow-clip rounded-full [--delay:200ms] md:block"
          >
            <div className="hero-orbit absolute inset-0 rounded-full border border-dashed border-ink/12 before:absolute before:inset-[12%] before:rounded-full before:border before:border-ink/8 after:absolute after:inset-[26%] after:rounded-full after:border after:border-ink/6">
              <span className="absolute top-[14.6%] left-[14.6%] size-2.5 -translate-1/2 rounded-full bg-mandarin" />
            </div>
          </div>
          <h1 className="hero-line relative font-display text-[clamp(2rem,5.5vw,4.25rem)] leading-[0.95] font-bold tracking-[-0.045em] uppercase [font-variation-settings:'opsz'_96]">
            <span>{heading}</span>
          </h1>
        </div>

        <ArchiveGrid
          perPage={perPage}
          loadMoreLabel={loadMoreLabel}
          cards={cards.map((card) => (
            <ArchiveCard key={card.slug} card={card} href={resolveSitePath(card.href)} labels={archiveLabels} />
          ))}
        />
      </section>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${siteConfig.url}/` },
            { "@type": "ListItem", position: 2, name: heading, item: `${siteConfig.url}/tours/` },
          ],
        }}
      />
    </SiteShell>
    </PhotoTextScope>
  );
}
