import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cabPath } from "@/content/cabs/slugs";
import { resolveSitePath } from "@/content/routes";
import { shortDuration } from "@/content/tours/slugs";
import { ATTRACTIONS_TAG } from "@/features/attractions/server/attractions.read";
import { BLOG_TAG } from "@/features/blog/server/blog.service";
import { packagePath } from "@/features/cab-booking/search";
import { CAB_FARES_TAG, getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { CAB_PAGES_TAG, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { DESTINATIONS_TAG } from "@/features/destinations/server/destinations.service";
import { EXPERIENCES_TAG } from "@/features/experiences/server/experiences.service";
import { liveAddressOf } from "@/features/links/live-address";
import type { LinkType } from "@/features/links/link-page.types";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { pagePhotos } from "@/features/links/server/page-photos";
import { PAGES_TAG } from "@/features/pages/server/pages.service";
import { LABELS_TAG, THEMES_TAG } from "@/features/settings/server/settings.service";
import type { TourCardData } from "@/features/tours/components/tour-card";
import { listTourCards, TOURS_TAG } from "@/features/tours/server/tours.service";

export type PageCard = TourCardData & { type: LinkType };

const rupees = (n: number) => n.toLocaleString("en-IN");

/**
 * Every live page as a card, by its address (client request, 30 Dec 2026: added sections mix any
 * pages): the page's own title and photo; a tour's length and price; a taxi package's days and price per
 * cab; a cab page's starting fare. Cached and tagged like what it reads.
 */
export async function pageCards(): Promise<Map<string, PageCard>> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, ATTRACTIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, PAGES_TAG, BLOG_TAG, THEMES_TAG, LABELS_TAG);

  const more = new Map<string, Partial<TourCardData>>();
  const attempt = async (what: string, read: () => Promise<void>) => {
    try {
      await read();
    } catch (error) {
      console.error(`[sections] Could not read ${what} for the cards; they show without a price:`, error);
    }
  };
  const [pages, photos] = await Promise.all([
    linkablePages(),
    pagePhotos(),
    attempt("tours", async () => {
      for (const t of await listTourCards())
        more.set(t.href, {
          ...(t.duration && { duration: shortDuration(t.duration) }),
          ...(t.price ? { priceLabel: "From", price: t.price.amount, priceUnit: t.price.unit } : { priceOnRequest: true }),
          ...(t.badge && { badge: t.badge }),
        });
    }),
    attempt("taxi packages and cab pages", async () => {
      const fares = await getCabFares();
      for (const p of fares.catalog.packages) {
        const from = packageFrom(p);
        more.set(packagePath(p.slug), { duration: `${p.days} ${p.days === 1 ? "Day" : "Days"}`, ...(from > 0 ? { priceLabel: "From", price: rupees(from), priceUnit: "per cab" } : { priceOnRequest: true }) });
      }
      for (const slug of await listLiveCabSlugs()) {
        const fare = fares.cardFare(slug)?.fare ?? (await getCabPage(slug))?.cardFare;
        if (fare) more.set(cabPath(slug), { priceLabel: "From", price: rupees(fare), priceUnit: "per cab" });
      }
    }),
  ]);
  return new Map(pages.map((p) => [p.href, { title: p.text ?? p.title, href: resolveSitePath(p.href), image: photos.get(p.href)?.src ?? null, type: p.type, ...more.get(p.href) }]));
}

/** The cards of the picked pages that are live, in order, each once. */
export async function cardsOf(hrefs: readonly string[]): Promise<PageCard[]> {
  const all = await pageCards();
  const seen = new Set<string>();
  return hrefs.flatMap((href) => {
    const address = liveAddressOf(href);
    const card = address ? all.get(address) : undefined;
    if (!address || !card || seen.has(address)) return [];
    seen.add(address);
    return [card];
  });
}
