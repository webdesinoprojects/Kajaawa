/**
 * Breadcrumbs built from how content is linked, not typed on each page (client request,
 * 15 Dec 2026). A trail is the steps above the current page; the page's own name is
 * added last by whoever draws it. The same list feeds the visible trail and Google's
 * BreadcrumbList, so the two always match.
 */
import { siteConfig } from "@/config/site";
import { BLOG_CATEGORIES_PATH, BLOG_DESTINATIONS_PATH, blogCategoryPath, blogDestinationCategoryPath, blogDestinationPath } from "@/content/blog/slugs";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { PACKAGES_PATH, PACKAGES_ROW_ID } from "@/features/cab-booking/search";
import { getDestination, listLiveDestinations } from "@/features/destinations/server/destinations.service";
import { getBlogCategories } from "@/features/settings/server/settings.service";

/** `scrollTo`: the id of the section the step opens its page at (no "#" in addresses, see hash-free-links.tsx). */
export type Crumb = { label: string; href: string; scrollTo?: string };

export const HOME_CRUMB: Crumb = { label: "Home", href: "/" };
export const DESTINATIONS_CRUMB: Crumb = { label: "Destinations", href: "/destinations/" };

/** /cars/ is "Cars" in every breadcrumb (client's list), whatever its h1 or the menu say. */
export const CARS_CRUMB: Crumb = { label: "Cars", href: "/cars/" };

/** /cars/ is Home > Cars; a cab route page is Home > Cars > its title. */
export const carsTrail = (routePage: boolean): Crumb[] => (routePage ? [HOME_CRUMB, CARS_CRUMB] : [HOME_CRUMB]);

/** A destination's own pages, as their breadcrumbs name them (client's list, 15 Dec 2026). */
export type DestinationSectionPage = "tours" | "experiences" | "attractions" | "cabs";

/**
 * The client's names. The cabs page is "Cabs", as its tab says (client request, 21 Dec 2026;
 * it was "Taxi Packages").
 */
export const SECTION_CRUMB_LABEL: Record<DestinationSectionPage, string> = {
  tours: "Tours",
  experiences: "Things to Do",
  attractions: "Places to Visit",
  cabs: "Cabs",
};

/** Above a destination page: Home > Destinations (the page itself is "Delhi"). */
export const destinationTrail = (): Crumb[] => [HOME_CRUMB, DESTINATIONS_CRUMB];

/**
 * Above a destination's own page: Home > Destinations > Delhi (the page itself is "Tours",
 * "Things to Do", "Honeymoon Tours"…). With `section`, one step further down: Home >
 * Destinations > Delhi > Places to Visit (above an attraction).
 */
export function destinationSectionTrail(destination: { slug: string; name: string }, section?: DestinationSectionPage): Crumb[] {
  const trail = [...destinationTrail(), { label: destination.name, href: destinationPath(destination.slug) }];
  return section ? [...trail, { label: SECTION_CRUMB_LABEL[section], href: destinationSectionPath(destination.slug, section) }] : trail;
}

/** A theme page's own breadcrumb name: "Honeymoon Tours". */
export const themeCrumbLabel = (themeLabel: string) => `${themeLabel} Tours`;
/** An experience theme page's own breadcrumb name: "Adventure Experiences" (19 Dec 2026). */
export const experienceThemeCrumbLabel = (themeLabel: string) => `${themeLabel} Experiences`;
/** A places theme page's own breadcrumb name: the theme's own name, "Waterfalls" (21 Dec 2026). */
export const placesThemeCrumbLabel = (themeLabel: string) => themeLabel;

/**
 * The destination a tour or experience belongs to in its breadcrumb: its main destination
 * while that is ticked and published, else the first ticked published one, else none.
 */
export async function mainDestinationOf(item: { destinations: readonly string[]; mainDestination?: string }) {
  const live = await listLiveDestinations();
  const find = (slug: string | undefined) => (slug ? live.find((d) => d.slug === slug) : undefined);
  const main = item.mainDestination && item.destinations.includes(item.mainDestination) ? find(item.mainDestination) : undefined;
  return main ?? item.destinations.map(find).find(Boolean) ?? null;
}

/** The trail down to a destination's page, or to the destination itself while that page is empty (26 Dec 2026). */
async function openSectionTrail(destination: { slug: string; name: string }, section: DestinationSectionPage): Promise<Crumb[]> {
  const open = (await getDestination(destination.slug))?.openSections.includes(section);
  return destinationSectionTrail(destination, open ? section : undefined);
}

/**
 * Above a tour or experience page: always Home > Destinations > Delhi > Tours, whichever
 * pages it shows on (client request, 21 Dec 2026: never "Things to Do"). With no published
 * destination: Home > Tours. No "Tours" step while the destination's Tours page is empty.
 */
export async function listingTrail(item: { destinations: readonly string[]; mainDestination?: string; pages?: readonly string[] }): Promise<Crumb[]> {
  const destination = await mainDestinationOf(item);
  if (!destination) return [HOME_CRUMB, { label: "Tours", href: "/tours/" }];
  return openSectionTrail(destination, "tours");
}

/**
 * Above a taxi package page: Home > Destinations > Delhi > Taxi Packages (client's document,
 * 28 Dec 2026), from the first published destination it ticks. There is no such page: the step
 * opens the packages row of Delhi's Cabs page, which keeps the name "Cabs" itself. No step while
 * that page is empty. No destination: Home > Taxi packages.
 */
export async function packageTrail(ticked: readonly string[]): Promise<Crumb[]> {
  const live = ticked.length ? await listLiveDestinations() : [];
  const destination = ticked.map((slug) => live.find((d) => d.slug === slug)).find(Boolean);
  if (!destination) return [HOME_CRUMB, { label: "Taxi packages", href: PACKAGES_PATH }];
  const open = (await getDestination(destination.slug))?.openSections.includes("cabs");
  const trail = destinationSectionTrail(destination);
  return open ? [...trail, { label: "Taxi Packages", href: destinationSectionPath(destination.slug, "cabs"), scrollTo: PACKAGES_ROW_ID }] : trail;
}

export const BLOG_CRUMB: Crumb = { label: "Blog", href: "/blog/" };
export const BLOG_CATEGORIES_CRUMB: Crumb = { label: "Categories", href: BLOG_CATEGORIES_PATH };
export const BLOG_DESTINATIONS_CRUMB: Crumb = { label: "Destinations", href: BLOG_DESTINATIONS_PATH };

/** Above /blog/categories/ and /blog/destinations/: Home > Blog. */
export const blogTrail = (): Crumb[] => [HOME_CRUMB, BLOG_CRUMB];

/** Above a category's page: Home > Blog > Categories. */
export const blogCategoriesTrail = (): Crumb[] => [...blogTrail(), BLOG_CATEGORIES_CRUMB];

/**
 * Above a destination's blog page: Home > Blog > Destinations. With `destination`, one
 * step further (above its category page): Home > Blog > Destinations > Delhi.
 */
export function blogDestinationsTrail(destination?: { slug: string; name: string }): Crumb[] {
  const trail = [...blogTrail(), BLOG_DESTINATIONS_CRUMB];
  return destination ? [...trail, { label: destination.name, href: blogDestinationPath(destination.slug) }] : trail;
}

/**
 * Above a post, from its main destination and its category: Home > Blog > Delhi >
 * Travel Guides, with no "Destinations" step (client's document, 28 Dec 2026; the blog's
 * destination pages keep theirs). Without a published destination: Home > Blog >
 * Categories > Travel Guides; without a category: Home > Blog > Delhi; with neither:
 * Home > Blog.
 */
export async function blogPostTrail(post: { category?: string; destinations: readonly string[]; mainDestination?: string }): Promise<Crumb[]> {
  const [destination, categories] = await Promise.all([mainDestinationOf(post), getBlogCategories()]);
  const category = post.category ? categories.find((c) => c.id === post.category) : undefined;
  if (destination) {
    const trail = [...blogTrail(), { label: destination.name, href: blogDestinationPath(destination.slug) }];
    return category ? [...trail, { label: category.name, href: blogDestinationCategoryPath(destination.slug, category.id) }] : trail;
  }
  return category ? [...blogCategoriesTrail(), { label: category.name, href: blogCategoryPath(category.id) }] : blogTrail();
}

/** Google's BreadcrumbList for a trail and the page itself. */
export function breadcrumbLd(trail: readonly Crumb[], current: { label: string; url: string }) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [...trail.map((c) => ({ name: c.label, item: `${siteConfig.url}${c.href}` })), { name: current.label, item: current.url }].map((entry, i) => ({
      "@type": "ListItem",
      position: i + 1,
      ...entry,
    })),
  };
}
