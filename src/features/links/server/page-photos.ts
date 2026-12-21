import "server-only";
import { packagePath } from "@/features/cab-booking/search";
import { hasAttractionThemePage, hasExperienceThemePage, hasThemePage } from "@/content/destinations/schema";
import { cacheLife, cacheTag } from "next/cache";
import { blogPath } from "@/content/blog/slugs";
import { cabPath } from "@/content/cabs/slugs";
import { attractionPath, destinationPath, destinationSectionPath, destinationExperienceThemePath, destinationPlacesThemePath, destinationThemePath } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { ATTRACTIONS_TAG } from "@/features/attractions/server/attractions.read";
import { BLOG_TAG, listBlogCards } from "@/features/blog/server/blog.service";
import { CAB_FARES_TAG, getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { CAB_PAGES_TAG, getCabIndexPage, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { DESTINATIONS_TAG, getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { EXPERIENCES_TAG, getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { getPage, listLivePagePaths, PAGES_TAG } from "@/features/pages/server/pages.service";
import { THEMES_TAG } from "@/features/settings/server/settings.service";
import { listTourCards, TOURS_TAG } from "@/features/tours/server/tours.service";
import { liveAddressOf } from "../live-address";

type Photo = { src: string; alt: string };

/**
 * The photo a card shows for a page it opens (client decision, 18 Dec 2026): a "Related
 * destinations" card takes it from the page it links to instead of a photo uploaded on the
 * card. Keyed by the page's address, as `liveAddressOf` writes it. Each kind uses the photo its
 * own cards use:
 * - a destination: its first big photo; its Tours, Things to do and Cabs pages (and tour theme
 *   pages): their own top photo if they have one, else that first photo; its Attractions page:
 *   that first photo; an attraction: its photo;
 * - a tour: its card photo; an experience: its first gallery photo;
 * - a cab page: its top photo (also "All cabs"); a taxi package: its cover; a blog post: its cover;
 * - an old-site guide or place page: its top photo.
 * A page with no photo (the other main lists, a page without a top photo) is missing, so its
 * card is hidden. Each source that can't be read is skipped.
 */
export async function pagePhotos(): Promise<Map<string, Photo>> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, ATTRACTIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, PAGES_TAG, BLOG_TAG, THEMES_TAG);

  const photos = new Map<string, Photo>();
  const add = (href: string, photo: Photo | null | undefined) => {
    const address = liveAddressOf(href);
    if (address && photo?.src && !photos.has(address)) photos.set(address, { src: photo.src, alt: photo.alt });
  };
  const attempt = async (what: string, read: () => Promise<void>) => {
    try {
      await read();
    } catch (error) {
      console.error(`[links] Could not read ${what} for card photos:`, error);
    }
  };

  await attempt("destinations", async () => {
    for (const slug of await listLiveDestinationSlugs()) {
      const d = await getDestination(slug);
      if (!d) continue;
      const first = d.hero.images[0];
      add(destinationPath(slug), first);
      add(destinationSectionPath(slug, "tours"), d.toursPage.photo ?? first);
      add(destinationSectionPath(slug, "experiences"), d.thingsPage.photo ?? first);
      add(destinationSectionPath(slug, "attractions"), d.attractionsPage.photo ?? first);
      add(destinationSectionPath(slug, "cabs"), d.cabsPage.photo ?? first);
      for (const c of d.categories.filter((c) => hasThemePage(d, c.id))) add(destinationThemePath(slug, c.id), d.themePages?.[c.id]?.photo ?? d.toursPage.photo ?? first);
      for (const t of d.experienceThemes.filter((t) => hasExperienceThemePage(d, t.id))) add(destinationExperienceThemePath(slug, t.id), d.experienceThemePages?.[t.id]?.photo ?? d.thingsPage.photo ?? first);
      for (const t of d.attractionThemes.filter((t) => hasAttractionThemePage(d, t.id))) add(destinationPlacesThemePath(slug, t.id), d.attractionThemePages?.[t.id]?.photo ?? d.attractionsPage.photo ?? first);
      for (const a of d.attractions) add(attractionPath(slug, a.slug), a.image);
    }
  });
  await attempt("tours", async () => {
    for (const t of await listTourCards()) add(t.href, t.image ? { src: t.image, alt: t.title } : null);
  });
  await attempt("experiences", async () => {
    for (const slug of await listLiveExperienceSlugs()) {
      const e = await getExperience(slug);
      add(experiencePath(slug), e?.gallery[0]);
    }
  });
  await attempt("cab pages", async () => {
    const index = await getCabIndexPage();
    if (index?.heroImage) add("/cars/", { src: index.heroImage, alt: index.title ?? "Cabs" });
    for (const slug of await listLiveCabSlugs()) {
      const c = await getCabPage(slug);
      if (c?.heroImage) add(cabPath(slug), { src: c.heroImage, alt: c.title });
    }
  });
  await attempt("taxi packages", async () => {
    for (const p of (await getCabFares()).catalog.packages) add(packagePath(p.slug), p.cover ? { src: p.cover, alt: p.title } : null);
  });
  await attempt("blog posts", async () => {
    for (const post of await listBlogCards()) add(blogPath(post.slug), post.cover);
  });
  await attempt("pages", async () => {
    for (const path of await listLivePagePaths()) add(path, (await getPage(path))?.hero);
  });
  for (const url of legacyPageUrls()) {
    await attempt(url, async () => add(url, (await getLegacyPage(url))?.hero));
  }
  return photos;
}
