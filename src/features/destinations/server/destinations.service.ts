import "server-only";
import { codedAddress } from "@/server/content/address-code";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { cabPath } from "@/content/cabs/slugs";
import { LISTING_PAGES, pagesFromShowOn, type ListingPage } from "@/content/destinations/listing-pages";
import { destinationSchema, hasAttractionThemePage, hasExperienceThemePage, hasThemePage, type Destination, type DestinationData, type DestinationListing, type HubCabCard } from "@/content/destinations/schema";
import { knownThemes, type Theme } from "@/content/themes/schema";
import { arrange } from "../arrange";
import { eachOnce, takeTurns } from "../take-turns";
import { experiencePath } from "@/content/experiences/slugs";
import { attractionPath, destinationPath, destinationSections, placePath, placesThemeSegment } from "@/content/destinations/slugs";
import { attractionItemSchema } from "@/content/attractions/schema";
import type { Experience } from "@/content/experiences/schema";
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { tourAsExperience } from "@/features/tours/tour-as-experience";
import { destinationCopy } from "@/features/attractions/server/attractions.copy";
import { ATTRACTIONS_TAG, liveAttractionHomes, liveAttractionSlugs, publishedAttractionsOf } from "@/features/attractions/server/attractions.read";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { cabsForDestination } from "@/features/cab-booking/cab-places";
import { CAB_FARES_TAG, getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { CAB_PAGES_TAG, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { BLOG_TAG, listLiveBlogSlugs } from "@/features/blog/server/blog.service";
import { EXPERIENCES_TAG, getExperience } from "@/features/experiences/server/experiences.service";
import { fromPrice } from "@/features/experiences/pricing";
import { REVIEWS_TAG } from "@/features/reviews/server/reviews.service";
import { getTour, TOURS_TAG } from "@/features/tours/server/tours.service";
import { daysFromDuration, placesFromRoute } from "../destination-picks";
import { badgeOf, knownLabels, sectionLabel, type Label } from "@/content/labels/schema";
import { getLabels, getThemeLists, LABELS_TAG, THEMES_TAG } from "@/features/settings/server/settings.service";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { assertNotRedirected } from "@/server/content/redirected-address";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  checkDestination,
  checkDestinationDraft,
  createDestinationSchema,
  DESTINATION_STATUS_LIST,
  destinationStatusSchema,
  issueFields,
  saveDestinationSchema,
  type AdminDestinationStatus,
} from "../destinations-admin.schema";
import type { AdminDestination, AdminDestinationRow, CabPickOption, PickOption } from "../destinations-admin.types";
import { checkDestinationReferences } from "./destination-references";

/**
 * Destinations: what the website reads, and what the admin changes. Stored in PostgreSQL (`destinations`, via
 * Prisma): the whole destination minus its slug is one JSON column (`content`),
 * checked by zod (`destinationSchema`) on every save and every read. `name` is a copy
 * of content.name, set on every save, so the admin list can search it. Attractions
 * live inside their destination's content, each with its own page.
 *
 * Website reads are cached ("use cache") and tagged `destinations`. Every admin save
 * of a published destination, and every publish / unpublish, expires that tag, so the
 * pages, the header and the proxy's 404 list change on the next visit with no rebuild. The cache also refreshes itself every hour, which picks up changes made
 * outside the admin (the import script).
 *
 * References to other pages are checked when a destination is saved
 * (destination-references.ts). When it is read they are never errors: a picked tour
 * or experience that isn't published, or a cab card whose /cars/ page doesn't exist, is
 * just left out, so a card never leads to a 404.
 */

/** Cache tag on every website read of destinations. */
export const DESTINATIONS_TAG = "destinations";

const SLUG = /^[a-z0-9-]+$/;

/** A published destination as menus, search and the proxy need it. */
export type LiveDestination = { slug: string; name: string; attractions: string[] };

/**
 * One published destination, or null (unknown slug, draft, or data that fails the
 * check), as the website shows it. Its Tours page lists every published tour that ticks
 * it, and its Things to do page every published experience that ticks it plus those
 * tours that last a day or less (decided 14 Dec 2026), each in the order arranged in its
 * admin, unarranged ones first. Cards are read from the tours and experiences themselves;
 * the filter chips are the themes (Admin → Themes) those cards use. Cab cards only for cab
 * pages that exist. Tagged with tours, experiences, cab pages, labels and themes too, so
 * editing one of those changes the cards.
 */
export async function getDestination(slug: string): Promise<Destination | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, LABELS_TAG, THEMES_TAG, BLOG_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  if (!SLUG.test(slug)) return null;
  const row = await getDb().destination.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  if (!row) return null;
  const data = parse(slug, row.content);
  return data && drawDestination(data);
}

/**
 * A destination as its pages show it, from its stored (or, in the admin's live preview, not yet
 * saved) data: its cards, chips and labels filled in. Only published tours, attractions and cabs.
 */
export async function drawDestination(data: DestinationData): Promise<Destination> {
  const { slug } = data;
  // Attractions are their own records since 16 Dec 2026 (Admin → Attractions): the published
  // ones, in this destination's order. The copy stored inside the destination is for the
  // live site's older code only and is not read here.
  const destination = { ...data, attractions: await publishedAttractionsOf(slug, data.attractionOrder) };
  // Labels (Admin → Labels): each section shows the items carrying its chosen label; a
  // deleted label is ignored on items, and a section that used it shows Popular.
  const labels = await getLabels();
  const sectionLabels = {
    tours: sectionLabel(destination.sectionLabels.tours, labels),
    attractions: sectionLabel(destination.sectionLabels.attractions, labels),
    things: sectionLabel(destination.sectionLabels.things, labels),
    recommended: sectionLabel(destination.sectionLabels.recommended, labels),
    topThings: sectionLabel(destination.sectionLabels.topThings, labels),
    recommendedThings: sectionLabel(destination.sectionLabels.recommendedThings, labels),
    toursAttractions: sectionLabel(destination.sectionLabels.toursAttractions, labels),
    thingsAttractions: sectionLabel(destination.sectionLabels.thingsAttractions, labels),
    attractionsTours: sectionLabel(destination.sectionLabels.attractionsTours, labels),
    toursPopular: sectionLabel(destination.sectionLabels.toursPopular, labels),
    toursThings: sectionLabel(destination.sectionLabels.toursThings, labels),
    thingsTours: sectionLabel(destination.sectionLabels.thingsTours, labels),
    attractionsThings: sectionLabel(destination.sectionLabels.attractionsThings, labels),
    attractionsPopular: sectionLabel(destination.sectionLabels.attractionsPopular, labels),
  };
  const [{ listings, outings, popular, attractionsOnly }, themeLists, cabPages, blogSlugs] = await Promise.all([
    tickedListings(destination, labels, sectionLabels.tours),
    getThemeLists(),
    listLiveCabSlugs(),
    listLiveBlogSlugs(),
  ]);
  // An itinerary's blog link only while that post is published, so it never leads to a 404.
  const liveBlogs = new Set(blogSlugs);
  const itineraries = destination.itineraries.map(({ blog, ...it }) => (blog && liveBlogs.has(blog) ? { ...it, blog } : it));
  // Filter chips: the themes the cards use, in Admin → Themes order. The Tours page's come
  // from the tour list, the Things to do page's from the experience list (15 Dec 2026); each
  // card already carries the themes for the page it is on (tickedListings).
  const chips = (themes: readonly Theme[], used: (l: DestinationListing) => string[], list: DestinationListing[]) =>
    themes.filter((t) => list.some((l) => used(l).includes(t.id))).map((t) => ({ id: t.id, label: t.name, ...(t.wording && { wording: t.wording }) }));
  const withThemes = (l: DestinationListing, ids: string[]) => ({ ...l, categories: ids, experienceThemes: ids });
  const ownThemes = (themes: readonly Theme[]) => (l: DestinationListing & { themes: string[] }) => withThemes(l, knownThemes(l.themes, themes).map((t: Theme) => t.id));
  const tourCards = listings.map(ownThemes(themeLists.tours));
  const thingCards = outings.map(ownThemes(themeLists.experiences));
  // Popular cards (no chips): as they are on their own page, the Tours page first.
  const themed = new Map([...thingCards, ...tourCards].map((c) => [c.id, c]));
  // The Tours page's row under the photo: its own label (15 Dec 2026), the same order as
  // Top tours (those on the Tours page in its order, then the rest in the Things to do order).
  const seenOnTours = new Set<string>();
  const toursPopular = [...tourCards, ...thingCards].filter((c) => c.labels.includes(sectionLabels.toursPopular) && !seenOnTours.has(c.id) && seenOnTours.add(c.id));
  // Attraction themes: the shared attraction list (Admin → Themes, 15 Dec 2026), not the
  // destination's stored copy. Ticks no longer on the list are ignored, as with labels.
  const attractionThemes = themeLists.attractions.map((t) => ({ id: t.id, label: t.name }));
  const attractions = destination.attractions.map((a) => {
    const badge = badgeOf(a.labels, labels);
    return { ...a, themes: knownThemes(a.themes, themeLists.attractions).map((t) => t.id), labels: knownLabels(a.labels, labels), ...(badge && { badge }) };
  });
  // Cab cards fill themselves: every published cab page that ticks this destination (its
  // "Where this cab shows", client decision, 17 Dec 2026; before, the destination's places picked
  // them by the cab's trip). Each card's kinds are the page's ticked trip types (Admin → Themes,
  // a type deleted from the list is ignored), and the filter chips are the types present here, in
  // that list's order. The order arranged on the Cabs page tab (`cabOrder`, 16 Dec 2026): cabs not
  // in it yet first, A–Z, as the admin shows them.
  const pageOf = new Map(
    (await Promise.all(cabPages.map(async (slug) => [slug, await getCabPage(slug)] as const))).flatMap(([slug, page]) => (page?.destinations.includes(destination.slug) ? [[slug, page] as const] : [])),
  );
  const slugs = arrange(
    [...pageOf.keys()].map((key) => ({ key, createdAt: "" })),
    destination.cabOrder,
  ).map((c) => c.key);
  const cabs = slugs.map((slug) => ({ slug, themes: knownThemes(pageOf.get(slug)!.cabTypes, themeLists.cabs).map((t) => t.id) }));
  const present = new Set(cabs.flatMap((c) => c.themes));
  const cabThemes = themeLists.cabs.filter((t) => present.has(t.id)).map((t) => ({ id: t.id, label: t.name }));
  // Its pages with something in them (26 Dec 2026). Cabs also counts the price list's rows that tick it.
  const filled = {
    tours: tourCards.length > 0,
    experiences: thingCards.length > 0,
    attractions: attractions.length > 0,
    cabs: cabs.length > 0 || Object.values(cabsForDestination((await getCabFares()).catalog, slug)).some((rows) => rows.length > 0),
  };
  return {
    ...destination,
    openSections: destinationSections.filter((s) => filled[s]),
    attractions,
    attractionThemes,
    itineraries,
    sectionLabels,
    cabs,
    cabThemes,
    categories: chips(themeLists.tours, (l) => l.categories, tourCards),
    experienceThemes: chips(themeLists.experiences, (l) => l.experienceThemes, thingCards),
    listings: tourCards,
    outings: thingCards,
    popular: popular.map((c) => themed.get(c.id) ?? withThemes(c, [])),
    attractionsOnly: attractionsOnly.map((c) => withThemes(c, [])),
    toursPopular,
  };
}

/** A destination as its pages show it, drafts too: for the live preview of an attraction in it. Never cached. */
export async function getDestinationForPreview(slug: string): Promise<Destination | null> {
  if (!SLUG.test(slug)) return null;
  const row = await getDb().destination.findUnique({ where: { slug }, select: { content: true } });
  const data = row && parse(slug, row.content);
  return data ? drawDestination(data) : null;
}

/** The published tours and experiences that tick a destination, with when each was added. */
async function tickedBy(slug: string) {
  const db = getDb();
  const where = { status: "published" as const, content: { path: ["destinations"], array_contains: [slug] } };
  const [tours, experiences] = await Promise.all([
    db.tour.findMany({ where, select: { slug: true, createdAt: true } }),
    db.experience.findMany({ where, select: { slug: true, createdAt: true } }),
  ]);
  return { tours, experiences };
}

/**
 * The destination's Tours page cards and Things to do cards, each in the arranged order
 * (unarranged ones first), and its "Popular" cards. Every published tour and experience
 * that ticks the destination goes on the page(s) its "Show on" ticks (`pages`, 16 Dec 2026).
 * Those ticking only the Attractions page are on neither list (`attractionsOnly`, newest
 * first). The Popular cards ("Top tours" / "Popular … tours") are all of them that carry the
 * label chosen for that row, whatever page they are on: those on the Tours page in its
 * order, then the rest in the Things to do order, then the Attractions-only ones. A tour or
 * experience that fails its check on read is left out, as on its page.
 */
async function tickedListings(destination: DestinationData, labels: Label[], topLabel: string) {
  const ticked = await tickedBy(destination.slug);
  const [tours, experiences] = await Promise.all([
    Promise.all(ticked.tours.map((t) => getTour(t.slug))),
    Promise.all(ticked.experiences.map((e) => getExperience(e.slug))),
  ]);
  const added = new Map([...ticked.tours, ...ticked.experiences].map((r) => [r.slug, r.createdAt.toISOString()]));
  // Each card's themes on each page (15 Dec 2026): a tour's own themes are tour themes, with
  // its Things to do themes beside them; an experience's own are experience themes, with its
  // Tours page themes beside them.
  type Item = { kind: "tour" | "experience"; slug: string; pages: ListingPage[]; card: DestinationListing; onTours: string[]; onThings: string[] };
  const items: Item[] = [
    // Its type keeps a former experience's "experience:<slug>" key, so arranged orders stay (18 Dec 2026).
    ...tours.flatMap((t) => (t ? [{ kind: t.type, slug: t.slug, pages: t.pages, card: fromTour(t, labels), onTours: t.themes, onThings: t.thingsThemes }] : [])),
    ...experiences.flatMap((e) =>
      e ? [{ kind: "experience" as const, slug: e.slug, pages: e.pages, card: fromExperience(e, labels), onTours: e.toursThemes, onThings: e.themes }] : [],
    ),
  ].map((i) => ({ ...i, card: { ...i.card, pages: i.pages, popular: i.card.labels.includes(topLabel) } }));

  // Tours page order: addresses (tours and experiences share them); Things to do: "kind:slug".
  const onTours = items
    .filter((i) => i.pages.includes("tours"))
    .map((i) => ({ ...i, card: { ...i.card, themes: i.onTours }, key: i.slug, createdAt: added.get(i.slug)! }));
  const onThings = items
    .filter((i) => i.pages.includes("things"))
    .map((i) => ({ ...i, card: { ...i.card, themes: i.onThings }, key: `${i.kind}:${i.slug}`, createdAt: added.get(i.slug)! }));
  const listings = arrange(onTours, destination.tourOrder).map((i) => i.card);
  const outings = arrange(onThings, destination.thingOrder).map((i) => i.card);
  const attractionsOnly = items
    .filter((i) => !i.pages.includes("tours") && !i.pages.includes("things"))
    .sort((a, b) => added.get(b.slug)!.localeCompare(added.get(a.slug)!))
    .map((i) => i.card);
  const seen = new Set<string>();
  const popular = [...listings, ...outings, ...attractionsOnly].filter((c) => c.popular && !seen.has(c.id) && seen.add(c.id));
  return { listings, outings, popular, attractionsOnly };
}

/**
 * "Tours and experiences that visit <attraction>" on its page (client decisions, 16 Dec 2026):
 * every published tour and experience whose itinerary days pick it, whatever destinations they
 * tick and pages they show on, in the order arranged on the attraction (`visitOrder`); those
 * not arranged yet come after, the newest last. One that fails its check on read is left out.
 */
export async function visitingListings(attractionSlug: string, order: readonly string[]): Promise<DestinationListing[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TOURS_TAG, EXPERIENCES_TAG, LABELS_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  const db = getDb();
  // Each one's list of every picked attraction (`attractions`, rebuilt from its days on every save).
  const where = { status: "published" as const, content: { path: ["attractions"], array_contains: [attractionSlug] } };
  const [tourRows, experienceRows, labels] = await Promise.all([
    db.tour.findMany({ where, select: { slug: true, createdAt: true } }),
    db.experience.findMany({ where, select: { slug: true, createdAt: true } }),
    getLabels(),
  ]);
  const [tours, experiences] = await Promise.all([Promise.all(tourRows.map((r) => getTour(r.slug))), Promise.all(experienceRows.map((r) => getExperience(r.slug)))]);
  const items = [
    ...tours.flatMap((t, i) => (t ? [{ key: `${t.type}:${t.slug}`, createdAt: tourRows[i]!.createdAt.toISOString(), card: fromTour(t, labels) }] : [])),
    ...experiences.flatMap((e, i) => (e ? [{ key: `experience:${e.slug}`, createdAt: experienceRows[i]!.createdAt.toISOString(), card: fromExperience(e, labels) }] : [])),
  ];
  return arrange(items, order, "last").map((i) => i.card);
}

/**
 * "You might also like" on an experience's page (client decision, 18 Dec 2026): the tours and
 * experiences the admin picked, in the picked order, as the same cards as the destination pages.
 * A slug is a tour's or an experience's (both live at /tours/<slug>/, so they never clash); one
 * that isn't published is left out.
 */
export async function relatedListings(slugs: readonly string[]): Promise<DestinationListing[]> {
  if (!slugs.length) return [];
  const [items, labels] = await Promise.all([
    Promise.all(slugs.map(async (slug) => {
      const tour = await getTour(slug);
      if (tour) return { tour };
      const experience = await getExperience(slug);
      return experience ? { experience } : null;
    })),
    getLabels(),
  ]);
  return items.flatMap((i) => (i?.tour ? [fromTour(i.tour, labels)] : i?.experience ? [fromExperience(i.experience, labels)] : []));
}

/** An attraction as a card in an Attractions page row (21 Dec 2026): photo, name, its short line, its page. */
export type PlaceRowCard = { slug: string; name: string; text: string; image: { src: string; alt: string }; href: string };
/** One card of an Attractions page row: a tour or experience, or an attraction. */
export type PickedCard = { kind: "listing"; listing: DestinationListing } | { kind: "place"; place: PlaceRowCard };

/**
 * An Attractions page row's cards (client decisions, 21 Dec 2026), in the picked order: tours and
 * experiences ("tour:<address>") as on every destination page, attractions ("attraction:<address>",
 * from any destination) with the same card shape. One that isn't published is left out.
 */
export async function pickedCards(picks: readonly string[]): Promise<PickedCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TOURS_TAG, EXPERIENCES_TAG, LABELS_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  if (!picks.length) return [];
  const slugOf = (kind: string) => picks.filter((p) => p.startsWith(`${kind}:`)).map((p) => p.slice(kind.length + 1));
  const [listings, homes, placeRows] = await Promise.all([
    relatedListings(slugOf("tour")),
    liveAttractionHomes(),
    getDb().attraction.findMany({ where: { slug: { in: slugOf("attraction") }, status: "published" }, select: { slug: true, content: true } }),
  ]);
  const places = new Map(
    placeRows.flatMap((r) => {
      const parsed = attractionItemSchema.safeParse({ ...(r.content as object), slug: r.slug });
      const home = homes.get(r.slug);
      return parsed.success && home
        ? [[r.slug, { slug: r.slug, name: parsed.data.name, text: parsed.data.text, image: parsed.data.image, href: attractionPath(home, r.slug) }] as const]
        : [];
    }),
  );
  const bySlug = new Map(listings.map((l) => [l.slug, l]));
  return picks.flatMap<PickedCard>((p) => {
    const [kind, slug] = p.split(":") as [string, string];
    if (kind === "tour") {
      const listing = bySlug.get(slug);
      return listing ? [{ kind: "listing", listing }] : [];
    }
    const place = places.get(slug);
    return place ? [{ kind: "place", place }] : [];
  });
}

/**
 * What a tour's card shows (one shape for tours and experiences, 18 Dec 2026): as an experience's
 * card, with its route and card summary, under its type's key ("tour:<slug>" or "experience:<slug>").
 */
function fromTour(tour: UnifiedTour, labels: Label[]): DestinationListing {
  const card = fromExperience(tourAsExperience(tour), labels);
  const route = placesFromRoute(tour.card.route);
  return {
    ...card,
    id: `${tour.type}:${tour.slug}`,
    kind: tour.type,
    summary: tour.card.summary || card.summary,
    ...(route.length ? { route } : {}),
  };
}

/** What an experience's card shows. */
function fromExperience(experience: Experience, labels: Label[]): DestinationListing {
  const badge = badgeOf(experience.labels, labels);
  const { price, compareAt, unit } = fromPrice(experience);
  const days = experience.duration.type === "multi" ? daysFromDuration(experience.duration.label) : 1;
  return {
    id: `experience:${experience.slug}`,
    kind: "experience",
    slug: experience.slug,
    href: experiencePath(experience.slug),
    title: experience.title,
    summary: experience.summary,
    images: experience.gallery,
    days,
    durationLabel: experience.duration.label,
    route: [],
    rating: { average: experience.rating.average, count: experience.rating.count },
    price: { from: price, ...(compareAt ? { compareAt } : {}), unit },
    ...(badge && { badge }),
    categories: [],
    experienceThemes: [],
    labels: knownLabels(experience.labels, labels),
    popular: false,
    pages: experience.pages,
  };
}

/** Shown for a tour with no photo at all. */
const PLACEHOLDER_PHOTO = "/wp-content/uploads/2022/01/Dawki-River-5.jpg";

/**
 * The hub's cab routes as cards, everything read from the cab itself: title (the h1) and
 * hero photo from the cab page, the price from the cab price list (a route's cheapest
 * cab, an airport transfer's cheapest), or the page's own card price when the list has
 * none. Pages that aren't published were already left out by getDestination.
 */
export async function getHubCabs(destination: Destination): Promise<HubCabCard[]> {
  const [pages, fares] = await Promise.all([Promise.all(destination.cabs.map((c) => getCabPage(c.slug))), getCabFares()]);
  return destination.cabs.flatMap((c, i) => {
    const page = pages[i];
    if (!page) return [];
    const fare = fares.cardFare(c.slug)?.fare ?? page.cardFare;
    return [{ slug: c.slug, title: page.title, href: cabPath(c.slug), image: { src: page.heroImage ?? PLACEHOLDER_PHOTO, alt: "" }, ...(fare ? { fare } : {}), themes: c.themes }];
  });
}

/** Slugs of every published destination whose data passes the check, A–Z. */
export async function listLiveDestinationSlugs(): Promise<string[]> {
  return (await listLiveDestinations()).map((d) => d.slug);
}

/**
 * Every published destination with its name and attraction slugs, A–Z: for the
 * header menu, site search and the proxy's 404 check. Destinations whose data
 * fails the check are left out, like on their pages.
 */
export async function listLiveDestinations(): Promise<LiveDestination[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, ATTRACTIONS_TAG);
  const [rows, attractions] = await Promise.all([
    getDb().destination.findMany({ where: { status: "published" }, select: { slug: true, content: true }, orderBy: { slug: "asc" } }),
    // Their published attractions, from the attractions table (16 Dec 2026).
    liveAttractionSlugs(),
  ]);
  return rows.flatMap((r) => {
    const d = parse(r.slug, r.content);
    return d ? [{ slug: d.slug, name: d.name, attractions: attractions.get(d.slug) ?? [] }] : [];
  });
}

/**
 * Every destination page under its overview that has something in it, as "<destination>/<section>"
 * ("meghalaya-d101/tours"; 26 Dec 2026). For the proxy, which sends an empty one to the main page,
 * and the sitemap. Tagged like getDestination, so the first tour or cab added opens its page.
 */
export async function listOpenDestinationSections(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, ATTRACTIONS_TAG);
  const slugs = await listLiveDestinationSlugs();
  const destinations = await Promise.all(slugs.map((slug) => getDestination(slug)));
  return destinations.flatMap((d) => (d ? d.openSections.map((s) => `${d.slug}/${s}`) : []));
}

/**
 * Every destination theme page that exists, as "<destination>/<theme>" (the way their
 * URLs pair them): one for each theme the tours on a published destination's Tours page
 * use (15 Dec 2026). For the proxy's 404 check and the prerendered list. Tagged like
 * getDestination, so ticking or unticking a theme on a tour changes it.
 */
export async function listLiveThemePages(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, THEMES_TAG);
  const slugs = await listLiveDestinationSlugs();
  const destinations = await Promise.all(slugs.map((slug) => getDestination(slug)));
  // Only the themes switched on in Theme pages (21 Dec 2026).
  return destinations.flatMap((d) => (d ? d.categories.filter((c) => hasThemePage(d, c.id)).map((c) => `${d.slug}/${c.id}`) : []));
}

/**
 * Every experience theme page that exists, as "<destination>/<theme>": one for each theme the
 * things to do on a published destination's Things to do page use (19 Dec 2026). Same use and
 * tags as listLiveThemePages.
 */
export async function listLiveExperienceThemePages(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, THEMES_TAG);
  const slugs = await listLiveDestinationSlugs();
  const destinations = await Promise.all(slugs.map((slug) => getDestination(slug)));
  return destinations.flatMap((d) => (d ? d.experienceThemes.filter((t) => hasExperienceThemePage(d, t.id)).map((t) => `${d.slug}/${t.id}`) : []));
}

/**
 * Every attraction theme page that exists, as "<destination>/<address part>" ("meghalaya/waterfalls-places",
 * 21 Dec 2026): a theme switched on in the Theme pages tab that at least one of the destination's
 * published attractions has. Same use as the lists above.
 */
export async function listLiveAttractionThemePages(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, THEMES_TAG, ATTRACTIONS_TAG);
  const slugs = await listLiveDestinationSlugs();
  const destinations = await Promise.all(slugs.map((slug) => getDestination(slug)));
  return destinations.flatMap((d) =>
    d ? d.attractionThemes.filter((t) => hasAttractionThemePage(d, t.id) && d.attractions.some((a) => a.themes.includes(t.id))).map((t) => `${d.slug}/${placesThemeSegment(t.id)}`) : [],
  );
}

/** A destination's card on /destinations/. */
export type DestinationCard = {
  slug: string;
  name: string;
  tagline: string;
  /** The first photo of the destination's slideshow. */
  image: { src: string; alt: string };
  /** Tours shown on the hub (only those whose experience is published). */
  tourCount: number;
  attractionCount: number;
};

/** Every published destination as a card, A–Z (the /destinations/ page). */
export async function listDestinationCards(): Promise<DestinationCard[]> {
  const all = await Promise.all((await listLiveDestinationSlugs()).map((slug) => getDestination(slug)));
  return all.flatMap((d) =>
    d
      ? [
          {
            slug: d.slug,
            name: d.name,
            tagline: d.hero.tagline,
            image: { src: d.hero.images[0]!.src, alt: d.hero.images[0]!.alt },
            tourCount: d.listings.length,
            attractionCount: d.attractions.length,
          },
        ]
      : [],
  );
}

/** A destination's card in the row at the top of /tours/ (16 Dec 2026). */
export type TourDestinationCard = {
  slug: string;
  name: string;
  /** The first photo of the destination's slideshow, as on /destinations/. */
  image: { src: string; alt: string };
  /** The tours and experiences on its Tours page, what a click on the card shows. */
  tourCount: number;
  /** The lowest price on its Tours page; 0 = none priced. */
  fromPrice: number;
  fromUnit: string;
  /** When it was added (ISO), for the order of destinations not arranged yet. */
  createdAt: string;
};

/**
 * The /tours/ page's destination cards: every published destination with at least one tour
 * on its Tours page, in the order arranged on Admin → Home page → The /tours/ page
 * (destinations not arranged yet first, newest first).
 */
export async function listTourDestinationCards(order: readonly string[]): Promise<TourDestinationCard[]> {
  "use cache";
  cacheLife("hours");
  // The same tags as getDestination: saving a destination, tour or experience refreshes the cards.
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, LABELS_TAG, THEMES_TAG, BLOG_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  const rows = await getDb().destination.findMany({ where: { status: "published" }, select: { slug: true, createdAt: true } });
  const cards = await Promise.all(
    rows.map(async (r): Promise<TourDestinationCard | null> => {
      const d = await getDestination(r.slug);
      if (!d || !d.listings.length) return null;
      const priced = d.listings.filter((l) => l.price.from > 0);
      const cheapest = priced.length ? priced.reduce((a, b) => (b.price.from < a.price.from ? b : a)) : null;
      return {
        slug: d.slug,
        name: d.name,
        image: { src: d.hero.images[0]!.src, alt: d.hero.images[0]!.alt },
        tourCount: d.listings.length,
        fromPrice: cheapest?.price.from ?? 0,
        fromUnit: cheapest?.price.unit ?? "",
        createdAt: r.createdAt.toISOString(),
      };
    }),
  );
  return arrange(
    cards.filter((c): c is TourDestinationCard => c !== null).map((c) => ({ ...c, key: c.slug })),
    order,
  );
}

/** A destination's card at the top of /attractions/ or /things-to-do/, with how many its own page lists. */
export type DestinationCountCard = { slug: string; name: string; image: { src: string; alt: string }; count: number };
/** One attraction in the /attractions/ list. */
export type AttractionListCard = { slug: string; name: string; place: string; image: { src: string; alt: string }; href: string };

/** Every published destination, in the order arranged in the admin (not arranged yet first, newest first). */
async function destinationsInOrder(order: readonly string[]): Promise<Destination[]> {
  const rows = await getDb().destination.findMany({ where: { status: "published" }, select: { slug: true, createdAt: true } });
  const read = await Promise.all(rows.map(async (r) => ({ key: r.slug, createdAt: r.createdAt.toISOString(), d: await getDestination(r.slug) })));
  return arrange(read, order).flatMap(({ d }) => (d ? [d] : []));
}

const countCard = (d: Destination, count: number): DestinationCountCard => ({ slug: d.slug, name: d.name, image: { src: d.hero.images[0]!.src, alt: d.hero.images[0]!.alt }, count });

/**
 * What /attractions/ shows (client request, 31 Dec 2026): a card for every published destination
 * with attractions, and every attraction once, under the destination its page belongs to.
 * Destinations take turns in the list, so the first rows aren't all from one.
 */
export async function listAllAttractions(order: readonly string[]): Promise<{ destinations: DestinationCountCard[]; attractions: AttractionListCard[] }> {
  "use cache";
  cacheLife("hours");
  // The same tags as getDestination, as for the /tours/ cards.
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, LABELS_TAG, THEMES_TAG, BLOG_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  const listed = (await destinationsInOrder(order)).filter((d) => d.attractions.length);
  return {
    destinations: listed.map((d) => countCard(d, d.attractions.length)),
    attractions: takeTurns(
      listed.map((d) =>
        d.attractions
          .filter((a) => (a.home ?? d.slug) === d.slug)
          .map((a) => ({ slug: a.slug, name: a.name, place: a.place.trim(), image: { src: a.image.src, alt: a.image.alt }, href: placePath(d.slug, a) })),
      ),
    ),
  };
}

/**
 * What /things-to-do/ shows, the same way: every tour and experience on a published destination's
 * Things to do page. One in several destinations is listed once, at its first turn.
 */
export async function listAllThings(order: readonly string[]): Promise<{ destinations: DestinationCountCard[]; things: DestinationListing[] }> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, LABELS_TAG, THEMES_TAG, BLOG_TAG, ATTRACTIONS_TAG, REVIEWS_TAG);
  const listed = (await destinationsInOrder(order)).filter((d) => d.outings.length);
  return {
    destinations: listed.map((d) => countCard(d, d.outings.length)),
    things: eachOnce(takeTurns(listed.map((d) => d.outings)), (l) => l.id),
  };
}

/** Every destination (drafts too, marked), for arranging the /tours/, /attractions/ and /things-to-do/ pages' cards in the admin. */
export async function tourDestinationChoices(): Promise<{ slug: string; name: string; draft: boolean; createdAt: string; id: string }[]> {
  const rows = await getDb().destination.findMany({ select: { id: true, slug: true, status: true, content: true, createdAt: true }, orderBy: { slug: "asc" } });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: String((r.content as { name?: unknown } | null)?.name ?? r.slug),
    draft: r.status !== "published",
    createdAt: r.createdAt.toISOString(),
  }));
}

/** The stored content checked against the schema; null (and logged) if it fails. */
function parse(slug: string, content: unknown): DestinationData | null {
  const parsed = destinationSchema.safeParse({ ...(content as object), slug });
  if (parsed.success) return parsed.data;
  // Saved data is checked on every save, so this means someone edited the database by hand.
  console.error(`[destinations] "${slug}" fails the destination check and is hidden:`, issueFields(parsed.error));
  return null;
}

/** After any change the website shows: its cached destinations are dropped at once. */
function refreshWebsite(): void {
  revalidateTag(DESTINATIONS_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.
// Errors are ApiError (403, 404, 409, 422 with field errors); the API routes turn
// them into replies.

type StoredDestination = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Content = Omit<DestinationData, "slug">;

/** `content` as Prisma's JSON input type (it is plain JSON: checked by zod). */
const asJson = (content: Content) => content as unknown as Prisma.InputJsonValue;

const statusOf = (s: string): AdminDestinationStatus => ((DESTINATION_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminDestinationStatus) : "draft");

/** How many destinations are published and how many are drafts, for the dashboard. */
export async function destinationCounts(user: SessionUser): Promise<{ published: number; draft: number }> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const [published, draft] = await Promise.all([db.destination.count({ where: { status: "published" } }), db.destination.count({ where: { status: "draft" } })]);
  return { published, draft };
}

/** One page of destinations for the admin list, with a count per status. Search: address or name. */
export async function listDestinationsAdmin(user: SessionUser, query: ListQuery<AdminDestinationStatus>): Promise<Paged<AdminDestinationRow>> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["slug", "name"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.destination.groupBy({ by: ["status"], _count: { _all: true } });
  const tourCounts = await tourCountsByDestination();
  return pagedList({
    query,
    statuses: DESTINATION_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.destination.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.destination.count({ where })]),
    countByStatus,
    toItem: (d) => toRow(d, tourCounts),
  });
}

/**
 * What the editor's pickers offer: every tour and experience (drafts too, marked) a
 * destination can pick, every /cars/ page a cab card can open (titles are the pages'
 * h1) with the destinations and trip types each ticks.
 * Needs destinations:view only, so editing destinations doesn't need tour access.
 */
export async function destinationLinkOptions(
  user: SessionUser,
): Promise<{
  tours: PickOption[];
  experiences: PickOption[];
  cabPages: CabPickOption[];
  labels: Label[];
  /** The shared attraction themes (Admin → Themes), for each attraction's ticks. */
  attractionThemes: { value: string; label: string }[];
}> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const idsOf = (content: unknown, key: "labels" | "destinations" | "cabTypes") => {
    const list = (content as Record<string, unknown> | null)?.[key];
    return Array.isArray(list) ? list.filter((l): l is string => typeof l === "string") : [];
  };
  const labelsOf = (content: unknown) => idsOf(content, "labels");
  // Its "Show on" ticks; one saved before 16 Dec 2026 gets them from its older `showOn`.
  // A tour starts on the Tours page, an experience on the Things to do page (their schema defaults).
  const pagesOf = (content: unknown, fallback: "tours" | "things"): ListingPage[] => {
    const c = content as { pages?: unknown; showOn?: unknown } | null;
    if (Array.isArray(c?.pages)) return LISTING_PAGES.filter((p) => (c.pages as unknown[]).includes(p));
    return pagesFromShowOn(c?.showOn, fallback);
  };
  const [tourRows, rows, cabRows, fares, labels, themeLists] = await Promise.all([
    db.tour.findMany({ select: { id: true, slug: true, title: true, status: true, content: true, createdAt: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select: { id: true, slug: true, status: true, content: true, createdAt: true }, orderBy: { slug: "asc" } }),
    db.cabPage.findMany({ select: { id: true, slug: true, title: true, status: true, content: true }, orderBy: { slug: "asc" } }),
    getCabFares(),
    getLabels(),
    getThemeLists(),
  ]);
  const label = (r: { slug: string; title: string; status: string }) => `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}`;
  // One tour list since 18 Dec 2026: a tour of type "experience" is listed as an experience (its
  // order key stays "experience:<slug>"), and an experience already moved into the tour list isn't
  // listed twice from its old table.
  const typeOf = (content: unknown) => ((content as { type?: unknown } | null)?.type === "experience" ? "experience" : "tour");
  const movedSlugs = new Set(tourRows.map((r) => r.slug));
  const experienceRows = [
    ...tourRows.filter((r) => typeOf(r.content) === "experience").map((r) => ({ ...r, content: { pages: ["tours"], ...(r.content as object) } })),
    ...rows.filter((r) => !movedSlugs.has(r.slug)),
  ];
  return {
    tours: tourRows.filter((r) => typeOf(r.content) === "tour").map((r) => {
      // The one-tour shape has the text in `label`; the older one in `value`.
      const d = (r.content as { type?: unknown; duration?: { type?: unknown; label?: unknown; value?: unknown } | null } | null) ?? {};
      const duration = String((d.type ? d.duration?.label : d.duration?.value) ?? "");
      return {
        id: r.id,
        slug: r.slug,
        title: r.title || r.slug,
        draft: r.status === "draft",
        duration,
        days: d.type && d.duration?.type !== "multi" ? 1 : daysFromDuration(duration),
        labels: labelsOf(r.content),
        destinations: idsOf(r.content, "destinations"),
        pages: pagesOf(r.content, "tours"),
        createdAt: r.createdAt.toISOString(),
      };
    }),
    experiences: experienceRows.map((r) => {
      const c = (r.content ?? {}) as { title?: unknown; duration?: { type?: unknown; label?: unknown } };
      const duration = String(c.duration?.label ?? "");
      return {
        id: r.id,
        slug: r.slug,
        title: String(c.title ?? r.slug),
        draft: r.status === "draft",
        duration,
        days: c.duration?.type === "multi" ? daysFromDuration(duration) : 1,
        labels: labelsOf(r.content),
        destinations: idsOf(r.content, "destinations"),
        pages: pagesOf(r.content, "things"),
        createdAt: r.createdAt.toISOString(),
      };
    }),
    cabPages: cabRows.map((r) => {
      const c = (r.content ?? {}) as { heroImage?: unknown; cardFare?: unknown; cabTypes?: unknown };
      const listed = fares.cardFare(r.slug);
      const typed = typeof c.cardFare === "number" && c.cardFare > 0 ? c.cardFare : null;
      return {
        value: r.slug,
        label: label(r),
        id: r.id,
        draft: r.status === "draft",
        image: typeof c.heroImage === "string" && c.heroImage ? c.heroImage : null,
        fare: listed ? { amount: listed.fare, from: "fares" as const } : typed ? { amount: typed, from: "page" as const } : null,
        places: fares.pagePlaces(r.slug),
        destinations: idsOf(r.content, "destinations"),
        types: themeLists.cabs.filter((t) => idsOf(r.content, "cabTypes").includes(t.id)).map((t) => t.name),
      };
    }),
    labels,
    attractionThemes: themeLists.attractions.map((t) => ({ value: t.id, label: t.name })),
  };
}

/** One destination for the edit screen (drafts too), or 404. */
export async function getDestinationAdmin(user: SessionUser, id: string): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a new destination as a draft. Its slug (address) can't be changed later. */
export async function createDestination(user: SessionUser, raw: unknown): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = createDestinationSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const destination = await checkForSave(body.data.destination, { draft: true });
  // Attractions are their own records (Admin → Attractions, 16 Dec 2026): a new destination starts with none.
  const { slug: name, ...content } = { ...destination, attractions: [] };
  // New destinations get the client's address style: the name part staff wrote + "-d101" (21 Dec 2026).
  const slug = await codedAddress("destination", name);

  let row;
  try {
    row = await getDb().destination.create({
      data: { slug, status: "draft", content: asJson(content), name: content.name, createdById: user.id, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    // slug is the only unique column a new destination can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "A destination with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "destination.create",
    target: { type: "destination", id: row.id, label: content.name },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't on the website: nothing to refresh.
  return toAdmin(row);
}

/**
 * Saves the whole destination. `version` must match the saved record, so two people
 * editing at once can't silently overwrite each other (409 instead).
 */
export async function saveDestination(user: SessionUser, id: string, raw: unknown): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = saveDestinationSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "destinations", before.createdById);
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const content = withoutSlug(await checkForSave({ ...(body.data.destination as object), slug: before.slug }, { draft: before.status !== "published" }));
  // Attractions are edited on Admin → Attractions (16 Dec 2026): whatever the form sends, the
  // copy kept for the live site's older code is rebuilt from the attraction records, in the
  // order just saved (attractionOrder may have changed).
  content.attractions = await destinationCopy(before.slug, content.attractionOrder);

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let row;
  try {
    row = await getDb().destination.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), name: content.name, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this destination after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) {
    await recordAudit(user, { action: "destination.update", target: { type: "destination", id, label: content.name }, changes });
  }
  if (before.status === "published") refreshWebsite();
  return toAdmin(row);
}

/** Publishes or unpublishes (draft = hidden: its pages answer 404 and it leaves the menu). */
export async function setDestinationStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = destinationStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  assertCanChange(user, "destinations", before.createdById);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show, or that links to missing pages.
    await checkForSave({ ...(before.content as object), slug: before.slug }, { message: "This destination isn't ready to publish. Fill in the fields below first." });
    await assertNotRedirected(destinationPath(before.slug));
  }

  const row = await ifUnchanged("destination", getDb().destination.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name } }));

  await recordAudit(user, {
    action: "destination.update",
    target: { type: "destination", id, label: nameOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshWebsite();
  return toAdmin(row);
}

/**
 * The checks every save and publish runs: the destination's own data (zod), then its
 * links to other pages (every cab card's /cars/ page exists). `draft`: it may have empty boxes.
 * Throws 422 with field errors.
 */
async function checkForSave(raw: unknown, { message, draft = false }: { message?: string; draft?: boolean } = {}): Promise<DestinationData> {
  const checked = draft ? checkDestinationDraft(raw) : checkDestination(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  // Attractions tick the shared attraction list (Admin → Themes, 15 Dec 2026): a theme no
  // longer on it comes off quietly, as with tours. The destination keeps a copy of the list
  // in `attractionThemes` for the live site's older code, which checks ticks against it.
  const attractionList = (await getThemeLists()).attractions;
  const known = new Set(attractionList.map((t) => t.id));
  checked.destination.attractions = checked.destination.attractions.map((a) => ({ ...a, themes: [...new Set(a.themes)].filter((id) => known.has(id)) }));
  checked.destination.attractionThemes = attractionList.map((t) => ({ id: t.id, label: t.name }));
  // Drafts count: the website leaves out cards whose page isn't published.
  const db = getDb();
  const cabPages = await db.cabPage.findMany({ select: { slug: true } });
  const broken = checkDestinationReferences(checked.destination, { cabs: new Set(cabPages.map((c) => c.slug)) });
  if (Object.keys(broken).length) throw ApiError.validation(broken, message ?? "Some links point to pages that don't exist.");
  return checked.destination;
}

async function findById(id: string): Promise<StoredDestination> {
  if (!isUuid(id)) throw ApiError.notFound("No destination with this id.");
  const row = await getDb().destination.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No destination with this id.");
  return row;
}

const nameOf = (d: StoredDestination) => String((d.content as { name?: unknown } | null)?.name ?? d.slug);

/** How many published tours tick each destination (the admin list's tour count). */
async function tourCountsByDestination(): Promise<Map<string, number>> {
  const rows = await getDb().tour.findMany({ where: { status: "published" }, select: { content: true } });
  const counts = new Map<string, number>();
  for (const r of rows) {
    const ticked = (r.content as { destinations?: unknown } | null)?.destinations;
    if (Array.isArray(ticked)) for (const slug of new Set(ticked)) if (typeof slug === "string") counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return counts;
}

function toRow(d: StoredDestination, tourCounts: ReadonlyMap<string, number>): AdminDestinationRow {
  const c = (d.content ?? {}) as Partial<DestinationData>;
  return {
    id: d.id,
    slug: d.slug,
    name: nameOf(d),
    status: statusOf(d.status),
    listingCount: tourCounts.get(d.slug) ?? 0,
    attractionCount: Array.isArray(c.attractions) ? c.attractions.length : 0,
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

function toAdmin(d: StoredDestination): AdminDestination {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(d.content as object), slug: d.slug };
  const checked = checkDestinationDraft(raw);
  return {
    id: d.id,
    slug: d.slug,
    status: statusOf(d.status),
    destination: checked.ok ? checked.destination : (raw as DestinationData),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
    createdById: d.createdById,
  };
}

/** What is stored in `content`: the destination without its slug (kept beside it). */
function withoutSlug(destination: DestinationData): Content {
  const content: Partial<DestinationData> = { ...destination };
  delete content.slug;
  return content as Content;
}
