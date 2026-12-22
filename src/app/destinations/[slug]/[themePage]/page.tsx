import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { destinationThemePath, destinationExperienceThemePath, parseThemePageSegment } from "@/content/destinations/slugs";
import { listLiveAttractionThemePages, listLiveExperienceThemePages, listLiveThemePages } from "@/features/destinations/server/destinations.service";
import { PlacesThemePage, placesThemeMetadata } from "@/features/destinations/theme-pages/places-theme-page";
import { ThingsThemePage, thingsThemeMetadata } from "@/features/destinations/theme-pages/things-theme-page";
import { TourThemePage, tourThemeMetadata } from "@/features/destinations/theme-pages/tour-theme-page";

/**
 * A destination's theme pages in the client's address style (21 Dec 2026):
 *   /destinations/meghalaya/honeymoon-tours/        → that theme's tours
 *   /destinations/meghalaya/adventure-things-to-do/ → that theme's things to do
 *   /destinations/meghalaya/waterfalls-places/      → that attraction theme's places
 * The fixed sections beside this folder (tours/, experiences/, attractions/, cabs/) are their own
 * routes and win over it. Earlier addresses of these pages 301 here (src/proxy.ts).
 */

/** Built from its address alone, prerendered per address (see the Tours page). */
export const instant = false;

/** Static; an address with no fresh copy waits for its page (see the Tours page). */
export const ensureStatic = "navigation";

/** "meghalaya/family" → { slug: "meghalaya", themePage: "family-tours" } (the path helpers make the segment). */
const toParams = (pair: string, path: (slug: string, theme: string) => string) => {
  const [slug, theme] = pair.split("/") as [string, string];
  return { slug, themePage: path(slug, theme).split("/").at(-2)! };
};

export async function generateStaticParams() {
  const [tours, things, places] = await Promise.all([listLiveThemePages(), listLiveExperienceThemePages(), listLiveAttractionThemePages()]);
  const params = [
    ...tours.map((p) => toParams(p, destinationThemePath)),
    ...things.map((p) => toParams(p, destinationExperienceThemePath)),
    // Already "<destination>/<address part>".
    ...places.map((p) => {
      const [slug, themePage] = p.split("/") as [string, string];
      return { slug, themePage };
    }),
  ];
  // Next needs at least one address to build the route; with none, one that is "not found"
  // (not a theme page address, so the page answers 404; 22 Dec 2026).
  return params.length ? params : [{ slug: "none-yet", themePage: "none-yet" }];
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/[themePage]">): Promise<Metadata> {
  const { slug, themePage } = await params;
  const found = parseThemePageSegment(themePage);
  if (!found) return {};
  if (found.kind === "places") return placesThemeMetadata(slug, found.theme);
  return found.kind === "tours" ? tourThemeMetadata(slug, found.theme) : thingsThemeMetadata(slug, found.theme);
}

export default async function DestinationThemePageRoute({ params }: PageProps<"/destinations/[slug]/[themePage]">) {
  const { slug, themePage } = await params;
  const found = parseThemePageSegment(themePage);
  if (!found) notFound();
  if (found.kind === "places") return <PlacesThemePage slug={slug} segment={found.theme} />;
  return found.kind === "tours" ? <TourThemePage slug={slug} themeId={found.theme} /> : <ThingsThemePage slug={slug} themeId={found.theme} />;
}
