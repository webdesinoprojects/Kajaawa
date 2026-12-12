import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { cabPath } from "@/content/cabs/slugs";
import { CAB_TYPES } from "@/content/cabs/types";
import { destinationSchema, type Destination, type DestinationData, type DestinationListing, type DestinationThingPick, type DestinationTourPick, type HubCabCard } from "@/content/destinations/schema";
import { experiencePath } from "@/content/experiences/slugs";
import type { Experience } from "@/content/experiences/schema";
import type { Tour } from "@/content/tours/schema";
import { tourPath } from "@/content/tours/slugs";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { cabPlaceNames } from "@/features/cab-booking/cab-places";
import { cabPageTouches } from "@/features/cab-booking/cab-places";
import { CAB_FARES_TAG, getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { CAB_PAGES_TAG, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { EXPERIENCES_TAG, getExperience } from "@/features/experiences/server/experiences.service";
import { fromPrice } from "@/features/experiences/pricing";
import { getTour, TOURS_TAG } from "@/features/tours/server/tours.service";
import { daysFromDuration, placesFromRoute } from "../destination-picks";
import type { Prisma } from "@/generated/prisma/client";
import { hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  checkDestination,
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
 * check), as the website shows it: its picked tours and things to do become cards
 * read from the tours and experiences themselves, in the picked order, leaving out
 * any that aren't published; cab cards only for cab pages that exist. Tagged with
 * tours, experiences and cab pages too, so editing one of those changes the cards.
 */
export async function getDestination(slug: string): Promise<Destination | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG);
  if (!SLUG.test(slug)) return null;
  const row = await getDb().destination.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  if (!row) return null;
  const data = parse(slug, row.content);
  if (!data) return null;
  const { tours, things, ...destination } = data;
  // Picks whose tour or experience isn't published (or is gone) come back null and are
  // dropped, so the cards keep the picked order with gaps closed.
  const [listings, outings, cabPages, fares] = await Promise.all([
    Promise.all(tours.map(tourListing)),
    Promise.all(things.map(thingListing)),
    listLiveCabSlugs(),
    getCabFares(),
  ]);
  // Cab cards fill themselves: every published cab page whose trip starts or ends at one
  // of the destination's places (Cab fares knows each page's trip). Each card's kind is
  // the cab page's own (its "Cab type", else worked out from Cab fares), and the filter
  // chips are the kinds present here, in the shared order (src/content/cabs/types.ts).
  // The stored cab list only gives the card order (those first, the rest A–Z).
  const order = new Map(destination.cabs.map((c, i) => [c.slug, i]));
  const slugs = cabPages
    .filter((slug) => cabPageTouches(fares.pagePlaces(slug), destination.places))
    .sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || a.localeCompare(b));
  const pages = await Promise.all(slugs.map((slug) => getCabPage(slug)));
  const cabs = slugs.map((slug, i) => {
    const type = pages[i]?.cabType ?? fares.cabTypeOf(slug);
    return { slug, themes: type ? [type] : [] };
  });
  const present = new Set(cabs.flatMap((c) => c.themes));
  const cabThemes = CAB_TYPES.filter((t) => present.has(t.id)).map((t) => ({ id: t.id, label: t.label }));
  return { ...destination, cabs, cabThemes, listings: listings.flatMap((l) => l ?? []), outings: outings.flatMap((l) => l ?? []) };
}

/** A picked tour as a card, or null if it isn't published (or fails its check). */
async function tourListing(pick: DestinationTourPick): Promise<DestinationListing | null> {
  const tour = await getTour(pick.slug);
  return tour ? { ...fromTour(tour), popular: pick.popular, categories: pick.categories } : null;
}

/** A picked thing to do as a card, or null if it isn't published. */
async function thingListing(pick: DestinationThingPick): Promise<DestinationListing | null> {
  if (pick.kind === "tour") {
    const tour = await getTour(pick.slug);
    return tour ? { ...fromTour(tour), experienceThemes: pick.themes } : null;
  }
  const experience = await getExperience(pick.slug);
  return experience ? { ...fromExperience(experience), experienceThemes: pick.themes } : null;
}

/** What a tour's card shows. The photos: its card photo, then its gallery. */
function fromTour(tour: Tour): DestinationListing {
  const first = tour.price.tiers.find((t) => t.amount != null);
  const photos = [...(tour.card.image ? [{ src: tour.card.image, alt: tour.title }] : []), ...tour.gallery.map((g) => ({ src: g.src, alt: g.alt || tour.title }))];
  const images = photos.filter((p, i) => photos.findIndex((q) => q.src === p.src) === i);
  const duration = tour.duration?.value ?? "";
  return {
    id: `tour:${tour.slug}`,
    kind: "tour",
    slug: tour.slug,
    href: tourPath(tour.slug),
    title: tour.title,
    summary: tour.card.summary ?? tour.seo.description,
    images: images.length ? images : [{ src: PLACEHOLDER_PHOTO, alt: tour.title }],
    days: daysFromDuration(duration),
    durationLabel: duration,
    route: placesFromRoute(tour.card.route),
    rating: tour.card.rating ?? { average: 0, count: 0 },
    price: { from: first?.amount ?? 0, unit: first?.unit ?? "" },
    categories: [],
    experienceThemes: [],
    popular: false,
  };
}

/** What an experience's card shows. */
function fromExperience(experience: Experience): DestinationListing {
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
    ...(experience.badge ? { badge: experience.badge } : {}),
    categories: [],
    experienceThemes: [],
    popular: false,
  };
}

/** Shown for a tour with no photo at all. */
const PLACEHOLDER_PHOTO = "/media/home/Dawki-River-5.jpg";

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
    return [{ slug: c.slug, title: page.title, href: cabPath(c.slug), image: { src: page.heroImage ?? PLACEHOLDER_PHOTO, alt: page.title }, ...(fare ? { fare } : {}), themes: c.themes }];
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
  cacheTag(DESTINATIONS_TAG);
  const rows = await getDb().destination.findMany({ where: { status: "published" }, select: { slug: true, content: true }, orderBy: { slug: "asc" } });
  return rows.flatMap((r) => {
    const d = parse(r.slug, r.content);
    return d ? [{ slug: d.slug, name: d.name, attractions: d.attractions.map((a) => a.slug) }] : [];
  });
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
  return pagedList({
    query,
    statuses: DESTINATION_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.destination.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.destination.count({ where })]),
    countByStatus,
    toItem: toRow,
  });
}

/**
 * What the editor's pickers offer: every tour and experience (drafts too, marked) a
 * destination can pick, every /cars/ page a cab card can open (titles are the pages'
 * h1), and every place the cab price list names (for the destination's places).
 * Needs destinations:view only, so editing destinations doesn't need tour access.
 */
export async function destinationLinkOptions(
  user: SessionUser,
): Promise<{ tours: PickOption[]; experiences: PickOption[]; cabPages: CabPickOption[]; cabPlaces: string[] }> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const [tourRows, rows, cabRows, fares] = await Promise.all([
    db.tour.findMany({ select: { id: true, slug: true, title: true, status: true, content: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select: { id: true, slug: true, status: true, content: true }, orderBy: { slug: "asc" } }),
    db.cabPage.findMany({ select: { id: true, slug: true, title: true, status: true, content: true }, orderBy: { slug: "asc" } }),
    getCabFares(),
  ]);
  const label = (r: { slug: string; title: string; status: string }) => `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}`;
  return {
    tours: tourRows.map((r) => {
      const duration = String((r.content as { duration?: { value?: unknown } | null } | null)?.duration?.value ?? "");
      return { id: r.id, slug: r.slug, title: r.title || r.slug, draft: r.status === "draft", duration, days: daysFromDuration(duration) };
    }),
    experiences: rows.map((r) => {
      const c = (r.content ?? {}) as { title?: unknown; duration?: { type?: unknown; label?: unknown } };
      const duration = String(c.duration?.label ?? "");
      return {
        id: r.id,
        slug: r.slug,
        title: String(c.title ?? r.slug),
        draft: r.status === "draft",
        duration,
        days: c.duration?.type === "multi" ? daysFromDuration(duration) : 1,
      };
    }),
    cabPages: cabRows.map((r) => {
      const c = (r.content ?? {}) as { heroImage?: unknown; cardFare?: unknown };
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
        type: ((r.content ?? {}) as { cabType?: string }).cabType ?? fares.cabTypeOf(r.slug),
      };
    }),
    cabPlaces: cabPlaceNames(fares.catalog),
  };
}

/** One destination for the edit screen (drafts too), or 404. */
export async function getDestinationAdmin(user: SessionUser, id: string): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a new destination as a draft. Its slug (address) can't be changed later. */
export async function createDestination(user: SessionUser, raw: unknown): Promise<AdminDestination> {
  if (!hasPermission(user, "destinations:edit")) throw ApiError.forbidden();
  const body = createDestinationSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const destination = await checkForSave(body.data.destination);
  const { slug, ...content } = destination;

  let row;
  try {
    row = await getDb().destination.create({
      data: { slug, status: "draft", content: asJson(content), name: content.name, updatedById: user.id, updatedByName: user.name },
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
  if (!hasPermission(user, "destinations:edit")) throw ApiError.forbidden();
  const body = saveDestinationSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const content = withoutSlug(await checkForSave({ ...(body.data.destination as object), slug: before.slug }));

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
  if (!hasPermission(user, "destinations:edit")) throw ApiError.forbidden();
  const body = destinationStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show, or that links to missing pages.
    await checkForSave({ ...(before.content as object), slug: before.slug }, "This destination has errors. Fix them before publishing.");
  }

  let row;
  try {
    row = await getDb().destination.update({ where: { id: before.id }, data: { status, updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    // Deleted between reading and saving.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No destination with this id.");
    throw error;
  }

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
 * links to other pages (every picked tour and experience exists, every cab card's
 * /cars/ page exists). Throws 422 with field errors.
 */
async function checkForSave(raw: unknown, message?: string): Promise<DestinationData> {
  const checked = checkDestination(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  // Drafts count: the website leaves out cards whose page isn't published.
  const db = getDb();
  const [tours, experiences, cabPages] = await Promise.all([
    db.tour.findMany({ select: { slug: true } }),
    db.experience.findMany({ select: { slug: true } }),
    db.cabPage.findMany({ select: { slug: true } }),
  ]);
  const broken = checkDestinationReferences(checked.destination, {
    tours: new Set(tours.map((t) => t.slug)),
    experiences: new Set(experiences.map((e) => e.slug)),
    cabs: new Set(cabPages.map((c) => c.slug)),
  });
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

function toRow(d: StoredDestination): AdminDestinationRow {
  const c = (d.content ?? {}) as Partial<DestinationData>;
  return {
    id: d.id,
    slug: d.slug,
    name: nameOf(d),
    status: statusOf(d.status),
    listingCount: Array.isArray(c.tours) ? c.tours.length : 0,
    attractionCount: Array.isArray(c.attractions) ? c.attractions.length : 0,
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

function toAdmin(d: StoredDestination): AdminDestination {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(d.content as object), slug: d.slug };
  const parsed = destinationSchema.safeParse(raw);
  return {
    id: d.id,
    slug: d.slug,
    status: statusOf(d.status),
    destination: parsed.success ? parsed.data : (raw as DestinationData),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

/** What is stored in `content`: the destination without its slug (kept beside it). */
function withoutSlug(destination: DestinationData): Content {
  const content: Partial<DestinationData> = { ...destination };
  delete content.slug;
  return content as Content;
}

/**
 * The destinations whose places a cab's trip touches, so its cab page form can say where
 * the cab shows ("Shows on: Meghalaya"). Drafts too, marked. Only names and slugs, for
 * any admin who can see the cab page.
 */
export async function destinationsForCabTrip(tripPlaces: readonly string[]): Promise<{ name: string; slug: string; draft: boolean }[]> {
  if (!tripPlaces.length) return [];
  const rows = await getDb().destination.findMany({ select: { slug: true, name: true, status: true, content: true }, orderBy: { name: "asc" } });
  return rows.flatMap((r) => {
    const places = (r.content as { places?: unknown } | null)?.places;
    const list = Array.isArray(places) ? places.filter((p): p is string => typeof p === "string") : [];
    return cabPageTouches(tripPlaces, list) ? [{ name: r.name, slug: r.slug, draft: r.status === "draft" }] : [];
  });
}
