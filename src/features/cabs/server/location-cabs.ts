import "server-only";
import { cabPath } from "@/content/cabs/slugs";
import type { HubCabCard } from "@/content/destinations/schema";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { getCabPage, listLiveCabSlugs } from "./cab-pages.service";

/** The photo on a cab card whose page has no hero photo (as on destination Cabs pages). */
const PLACEHOLDER_PHOTO = "/wp-content/uploads/2022/01/Dawki-River-5.jpg";

export type LocatedCabCard = HubCabCard & { locations: string[] };

/**
 * Every published cab page as a card, with the cab locations it ticks (client request, 19 Dec
 * 2026): for /cars/'s locations section and a cab page's "More cabs in …". Title A–Z. The
 * reads are cached by their own functions (getCabPage, getCabFares).
 */
export async function liveCabCards(): Promise<LocatedCabCard[]> {
  const [slugs, fares] = await Promise.all([listLiveCabSlugs(), getCabFares()]);
  const pages = await Promise.all(slugs.map((slug) => getCabPage(slug)));
  return pages
    .flatMap((page) => {
      if (!page) return [];
      const fare = fares.cardFare(page.slug)?.fare ?? page.cardFare;
      return [
        {
          slug: page.slug,
          title: page.title,
          href: cabPath(page.slug),
          image: { src: page.heroImage ?? PLACEHOLDER_PHOTO, alt: "" },
          ...(fare ? { fare } : {}),
          themes: page.cabTypes,
          locations: page.locations,
        },
      ];
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
