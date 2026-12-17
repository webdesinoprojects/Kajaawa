/**
 * What a destination sub-page (its Tours, Things to do and Attractions pages) shows for the
 * parts it can have its own of (decided 14 Dec 2026): its own version when filled in,
 * otherwise the main page's. All three follow the same rules; only their standard titles
 * differ. Safe for the browser (the admin shows the standard titles greyed).
 */
import { rowTitle, type RowLabel } from "@/content/destinations/headings";
import type { AttractionsSubPage, CabsSubPage, Destination, DestinationSubPage } from "@/content/destinations/schema";
import { destinationSectionPath } from "@/content/destinations/slugs";
import { POPULAR, TOP_RATED } from "@/content/labels/schema";

export type SubPageKind = "tours" | "things" | "attractions" | "cabs";

/** Where each page lives under a destination. */
const SECTION = { tours: "tours", things: "experiences", attractions: "attractions", cabs: "cabs" } as const;

/**
 * A nearby card's link on a sub-page: another destination's main page address
 * ("/destinations/kaziranga/") opens that destination's same page (its Tours, Things to do
 * or Attractions page; user's decisions, 14 Dec 2026). Any other link opens as typed.
 */
export function toSamePage(href: string, kind: SubPageKind): string {
  const match = /^\/destinations\/([a-z0-9-]+)\/?(?:[?#].*)?$/.exec(href.trim());
  return match ? destinationSectionPath(match[1]!, SECTION[kind]) : href;
}

/** A sub-page's section titles: the typed ones, else that page's standard ones. */
export function subPageTitles(name: string, kind: SubPageKind, headings: DestinationSubPage["headings"] = {}) {
  const standard = {
    tours: { faqs: `Questions about ${name} tours`, nearby: "Explore tours nearby" },
    things: { faqs: `Frequently asked questions about things to do in ${name}`, nearby: "Explore nearby things to do" },
    attractions: { faqs: `Frequently asked questions about places to visit in ${name}`, nearby: "Explore nearby places to visit" },
    cabs: { faqs: `Questions about cabs in ${name}`, nearby: "Popular related destinations" },
  }[kind];
  return {
    reviews: headings.reviews || `What travellers say about ${name}`,
    info: headings.info || `Important information about ${name}`,
    guides: headings.guides || `${name} travel guide`,
    faqs: headings.faqs || standard.faqs,
    nearby: headings.nearby || standard.nearby,
    why: headings.why || "Planned by people who live here",
    links: headings.links || `More from ${name}`,
  };
}

/** The Attractions page's row titles (and two on each attraction's page): the typed ones, else the standard ones. */
export function attractionRowTitles(name: string, rows: AttractionsSubPage["rows"] = {}) {
  const standard = attractionRowStandard(name);
  return Object.fromEntries(Object.entries(standard).map(([k, v]) => [k, rows[k as keyof typeof standard] || v])) as typeof standard;
}

/** The standard row titles, as the page has always had them. */
export const attractionRowStandard = (name: string) => ({
  topThings: `Top ${name} experiences`,
  popular: `Popular ${name} tours`,
  places: `${name} tourist places`,
  itineraries: `Best ${name} travel itineraries`,
  moreTours: `More ${name} tours`,
  morePlaces: `More places to visit in ${name}`,
  placeFaqs: `Questions about places to visit in ${name}`,
});

/**
 * A sub-page's standard big title and Google title. The Attractions page's big title counts
 * its attractions ("The 8 must-visit attractions in Meghalaya"), as it always has.
 */
export const subPageTitle = (name: string, kind: SubPageKind, attractions = 0) =>
  ({ tours: name, things: `Things to do in ${name}`, attractions: `The ${attractions} must-visit attractions in ${name}`, cabs: `Cabs in ${name}` })[kind];
export const subPageSeoTitle = (name: string, kind: SubPageKind) =>
  ({ tours: `${name} Tour Packages`, things: `Things to Do in ${name}`, attractions: `Places to Visit in ${name}`, cabs: `Cabs in ${name}` })[kind];

/** The Cabs page's standard Google description, as it has always been. */
export const cabsSeoDescription = (name: string) => `Book a cab in ${name}: outstation routes, airport transfers, sightseeing and hourly rentals with local drivers.`;

/** The Cabs page's section titles: the typed ones, else the standard ones (16 Dec 2026). */
export function cabRowTitles(name: string, rows: CabsSubPage["rows"] = {}) {
  const standard = cabRowStandard(name);
  return Object.fromEntries(Object.entries(standard).map(([k, v]) => [k, rows[k as keyof typeof standard] || v])) as typeof standard;
}

/** The Cabs page's standard section titles, as the page has always had them. */
export const cabRowStandard = (name: string) => ({
  book: `Book a cab in ${name}`,
  cabs: `Cab routes in ${name}`,
  outstation: "Popular outstation routes",
  packages: "Sightseeing taxi packages",
  transfers: "Airport transfers",
  hourly: "Hourly rentals",
});

const either = <T>(own: T[], main: T[]) => (own.length ? own : main);

export function subPageContent(destination: Destination, kind: SubPageKind) {
  const own = { tours: destination.toursPage, things: destination.thingsPage, attractions: destination.attractionsPage, cabs: destination.cabsPage }[kind];
  const { name } = destination;
  // The Cabs page has no text under the photos unless it has its own (client request, 16 Dec 2026).
  const intro = kind === "cabs" ? own.intro : either(own.intro, destination.hero.intro);
  return {
    title: own.title || subPageTitle(name, kind, destination.attractions.length),
    tagline: own.tagline || destination.hero.tagline,
    intro,
    // Reviews come from Admin → Reviews (destinationReviews), not from these pages (15 Dec 2026).
    info: own.info ?? destination.info,
    /** The page's own HTML design for the same section, shown instead of the tabs (16 Dec 2026). */
    infoHtml: own.infoHtml?.trim() || undefined,
    guides: either(own.guides, destination.guides),
    faqs: either(own.faqs, destination.faqs),
    callback: own.callback ?? destination.callback,
    nearby: either(own.nearby, destination.nearby).map((n) => ({ ...n, href: toSamePage(n.href, kind) })),
    why: either(own.why, destination.why),
    tagGroups: either(own.tagGroups, destination.tagGroups),
    moreLinks: either(own.moreLinks, destination.moreLinks),
    seo: {
      title: own.seo.title || subPageSeoTitle(name, kind),
      // The Things to do and Attractions pages have always used their own intro for Google when they had one.
      description: own.seo.description || (kind !== "tours" && own.intro[0]) || (kind === "cabs" ? cabsSeoDescription(name) : destination.seo.description),
      // Its own share photo, else the main page's (15 Dec 2026).
      image: own.seo.image ?? sharePhotoOf(destination),
    },
    titles: subPageTitles(name, kind, own.headings),
  };
}

/**
 * The Tours page's "Popular … tours" row title when none is typed: named after the label
 * the row shows (its own choice on the Tours page tab), like the main page's rows: "Popular
 * Meghalaya tours" for Popular, "New tours in Meghalaya" for New.
 */
export const popularToursStandard = (name: string, label: RowLabel | undefined) => rowTitle("tours", name, label, `Popular ${name} tours`);

/**
 * The Tours page's "Top … experiences" and "Top attractions in …" row titles when none is
 * typed: named after the label each row shows (its own choice on the Tours page tab), like
 * Popular tours. Each keeps its usual title while it shows its starting label.
 */
export const toursThingsStandard = (name: string, label: RowLabel | undefined) => rowTitle("things", name, label, `Top ${name} experiences`, TOP_RATED);
export const toursAttractionsStandard = (name: string, label: RowLabel | undefined) => rowTitle("attractions", name, label, `Top attractions in ${name}`, POPULAR);

/** The most attractions the "Top attractions in …" row shows on the Tours and Things to do pages (15 Dec 2026). */
export const TOP_ATTRACTIONS_MAX = 20;

/**
 * The main page's share photo (Google, WhatsApp, Facebook): the one chosen in its Search
 * engines box, else its first big photo. The other pages use it unless they have their own.
 */
export const sharePhotoOf = (destination: Destination) => destination.seo.image ?? destination.hero.images[0];

/** The Tours page's background photo: its own, else the main page's first photo (no film). */
export const toursPagePhoto = (destination: Destination) => destination.toursPage.photo ?? destination.hero.images[0]!;

/* The Tours page's names, used before both pages shared these rules. */
export const toursPageContent = (destination: Destination) => subPageContent(destination, "tours");
export const toursPageTitles = (name: string, headings?: DestinationSubPage["headings"]) => subPageTitles(name, "tours", headings);
export const toursPageSeoTitle = (name: string) => subPageSeoTitle(name, "tours");
