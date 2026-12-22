import "server-only";
import { codedAddress } from "@/server/content/address-code";
import { linkStops, stayName } from "@/features/hotels/server/hotel-links";
import { toUnifiedTour, unifiedTourSchema, type TourType, type UnifiedTour } from "@/content/tours/unified-schema";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { formatAmount } from "@/content/tours/schema";
import { tourPath } from "@/content/tours/slugs";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { Prisma as PrismaNamespace, type Prisma } from "@/generated/prisma/client";
import { hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { assertTourAddressFree } from "@/server/content/tour-address";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  checkTour,
  createTourSchema,
  issueFields,
  saveTourSchema,
  TOUR_STATUS_LIST,
  tourStatusSchema,
  type AdminTourStatus,
} from "../tours-admin.schema";
import type { AdminTour, AdminTourRow, TourOption } from "../tours-admin.types";
import { badgeOf, type Label } from "@/content/labels/schema";
import { getLabels, LABELS_TAG } from "@/features/settings/server/settings.service";
import { getPageRatings, REVIEWS_TAG } from "@/features/reviews/server/reviews.service";
import { keepKnownAttractions } from "@/features/attractions/server/day-attractions";
import { checkWhereItShows } from "@/features/destinations/server/where-it-shows";

/**
 * Tours: what the website reads, and what the admin changes. Stored in PostgreSQL (`tours`, via Prisma): the
 * whole tour minus its slug is one JSON column (`content`), checked by zod
 * (`tourSchema`) on every save and every read. `title` is a copy of content.title
 * for the admin list; `sortOrder` is the tour's place on /tours/.
 *
 * Website reads are cached ("use cache") and tagged `tours`. Every admin save of a
 * published tour, and every publish / unpublish, expires that tag, so the tour page,
 * /tours/, every card, the sitemap and the proxy's 404 list change on the next visit
 * with no rebuild. The cache also refreshes itself every hour, which picks up changes
 * made outside the admin (the import script).
 *
 * Suggested tours are checked when a tour is saved (each must exist, drafts allowed).
 *
 * Cards are built from the tours themselves (title, duration, first price), so a
 * card always matches its page. A suggested tour that is unpublished or missing is
 * left out, so a card never leads to a 404.
 */

/** Cache tag on every website read of tours. */
export const TOURS_TAG = "tours";

const SLUG = /^[a-z0-9-]+$/;

/** A tour's card on /tours/ and in "Suggested Tour Packages". */
export type TourListCard = {
  slug: string;
  /** /tours/<slug>/ */
  href: string;
  title: string;
  image: string | null;
  /** Every page photo, the first one first, for cards that flip through them. */
  images: string[];
  /** "5 Days / 4 Nights"; empty when the tour has no duration. */
  duration: string;
  /** The tour's first price, when it has one. */
  price?: { label: string; amount: string; unit: string };
  /** Short words with icons: "Breakfast", "Sightseeing"… */
  includes: string[];
  /** The stops ("Shillong (1N) Cherrapunji (1N)"), for the big package-list cards. */
  route?: string;
  /** A few sentences, for the big package-list cards. */
  summary?: string;
  /** The first of its labels with a badge (Admin → Labels), shown on the photo. */
  badge?: string;
};

/** Shown before a card's price. */
const CARD_PRICE_LABEL = "Starting From:";

// ─── Website ─────────────────────────────────────────────────────────────────

/**
 * One published tour, or null (unknown slug, draft, or data that fails the check). In the
 * one-tour shape (18 Dec 2026), whatever shape it was saved in.
 */
export async function getTour(slug: string): Promise<UnifiedTour | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TOURS_TAG, REVIEWS_TAG);
  if (!SLUG.test(slug)) return null;
  const [row, ratings] = await Promise.all([getDb().tour.findUnique({ where: { slug, status: "published" }, select: { content: true } }), getPageRatings()]);
  const tour = row ? parse(slug, row.content) : null;
  if (!tour) return null;
  // The star rating is the average of its shown reviews (client decision, 18 Dec 2026), on
  // its page, its cards and for Google; no reviews = 0, which shows no stars anywhere. The
  // typed rating and topic scores stay stored, unread. A former experience's reviews are
  // still filed as an experience's.
  const rating = ratings[`${tour.type === "experience" ? "experience" : "tour"}:${slug}`] ?? { average: 0, count: 0 };
  return { ...tour, rating: { ...rating, breakdown: [] } };
}

/** Every published tour that passes the check, as cards, in /tours/ order. */
export async function listTourCards(): Promise<TourListCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TOURS_TAG, LABELS_TAG);
  const labels = await getLabels();
  const rows = await getDb().tour.findMany({
    where: { status: "published" },
    select: { slug: true, content: true },
    // The id (UUID v7, in time order) keeps tours with the same position in a fixed order.
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  return rows.flatMap((r) => {
    const tour = parse(r.slug, r.content);
    return tour ? [toCard(tour, labels)] : [];
  });
}

/** Slugs of every published tour, in /tours/ order. */
export async function listLiveTourSlugs(): Promise<string[]> {
  return (await listTourCards()).map((c) => c.slug);
}

/** Cards for the given slugs, in the given order, skipping unknown and unpublished ones. */
export async function getTourCards(slugs: readonly string[]): Promise<TourListCard[]> {
  const bySlug = new Map((await listTourCards()).map((c) => [c.slug, c]));
  return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
}

/** Every published tour's card, by slug: for pages that link to many tours. */
export async function liveTourCardsBySlug(): Promise<Map<string, TourListCard>> {
  return new Map((await listTourCards()).map((c) => [c.slug, c]));
}

/** Title of a published tour, or null. Labels enquiries on the server without trusting the browser. */
export async function tourTitle(slug: string): Promise<string | null> {
  return (await getTourCards([slug]))[0]?.title ?? null;
}

/**
 * The lowest price above 0 of any package, with what it is for: "per person" (a per-person
 * package's option, by its label) or "per group". Null when nothing is priced.
 */
export function cheapestPrice(tour: Pick<UnifiedTour, "packages">): { amount: number; unit: string } | null {
  let best: { amount: number; unit: string } | null = null;
  for (const p of tour.packages) {
    for (const o of p.priceOptions) {
      if (o.price > 0 && (!best || o.price < best.amount)) best = { amount: o.price, unit: p.pricingMode === "group" ? "per group" : p.pricingMode === "per-person-by-size" ? "per person" : `per ${o.label.trim().toLowerCase() || "person"}` };
    }
  }
  return best;
}

function toCard(tour: UnifiedTour, labels: Label[]): TourListCard {
  const first = cheapestPrice(tour);
  const badge = badgeOf(tour.labels, labels);
  return {
    slug: tour.slug,
    href: tourPath(tour.slug),
    title: tour.title,
    // Its first page photo (client decision, 16 Dec 2026).
    image: tour.gallery[0]?.src ?? null,
    images: tour.gallery.map((p) => p.src),
    duration: tour.duration.label,
    ...(first && { price: { label: CARD_PRICE_LABEL, amount: formatAmount(first.amount), unit: first.unit } }),
    includes: tour.card.includes,
    ...(tour.card.route && { route: tour.card.route }),
    ...((tour.card.summary || tour.summary) && { summary: tour.card.summary || tour.summary }),
    ...(badge && { badge }),
  };
}

/** The stored content checked against the schema; null (and logged) if it fails. */
function parse(slug: string, content: unknown): UnifiedTour | null {
  const parsed = unifiedTourSchema.safeParse({ ...(content as object), slug });
  if (parsed.success) return parsed.data;
  // Saved data is checked on every save, so this means someone edited the database by hand.
  console.error(`[tours] "${slug}" fails the tour check and is hidden:`, issueFields(parsed.error));
  return null;
}

/** After any change the website shows: its cached tours are dropped at once. */
function refreshWebsite(): void {
  revalidateTag(TOURS_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change
// (publishing is part of edit). Errors are ApiError (403, 404, 409, 422 with field
// errors); the API routes turn them into replies.

type StoredTour = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  sortOrder: number;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** What `content` holds: the tour in the one-tour shape (18 Dec 2026), without its slug. */
type Content = Omit<UnifiedTour, "slug">;

/** `content` as Prisma's JSON input type (it is plain JSON: checked by zod). */
const asJson = (content: Content) => content as unknown as Prisma.InputJsonValue;

const statusOf = (s: string): AdminTourStatus => ((TOUR_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminTourStatus) : "draft");

/** Gap left between tours added at the end, so one can later be placed between two. */
const SORT_STEP = 10;

/** Marked Type "Both": a tour and an experience at once. */
const ofBoth: Prisma.TourWhereInput = { content: { path: ["bothTypes"], equals: true } };

/**
 * A tour of this type only: stored as `content.type`; one saved before 18 Dec 2026 (no type) is a
 * tour. One marked "Both" is under neither, only under Both (client decision, 21 Dec 2026).
 * (A NOT on a missing key would leave those out: SQL compares it as unknown.)
 */
const ofType = (type: TourType): Prisma.TourWhereInput => ({
  AND: [
    type === "experience"
      ? { content: { path: ["type"], equals: "experience" } }
      : { OR: [{ content: { path: ["type"], equals: "tour" } }, { content: { path: ["type"], equals: PrismaNamespace.AnyNull } }] },
    { OR: [{ content: { path: ["bothTypes"], equals: false } }, { content: { path: ["bothTypes"], equals: PrismaNamespace.AnyNull } }] },
  ],
});

const ofFilter = (type: TourType | "both"): Prisma.TourWhereInput => (type === "both" ? ofBoth : ofType(type));

/**
 * One page of tours for the admin list, in /tours/ order (drafts sit where they will
 * appear once published), with a count per status and per type. Search: address or title.
 * `type` narrows it to tours or experiences (client decision, 18 Dec 2026), or to the ones
 * marked "Both" (21 Dec 2026).
 */
export async function listToursAdmin(
  user: SessionUser,
  query: ListQuery<AdminTourStatus>,
  type: TourType | "both" | null = null,
): Promise<Paged<AdminTourRow> & { types: Record<TourType | "both" | "all", number> }> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const db = getDb();
  const where: Prisma.TourWhereInput = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["slug", "title"]),
    ...(type ? ofFilter(type) : {}),
  };
  // The status tabs count within the chosen type. Declared on its own: Prisma's groupBy types
  // can't be inferred from pagedList's parameter.
  const countByStatus = () => db.tour.groupBy({ by: ["status"], where: type ? ofFilter(type) : {}, _count: { _all: true } });
  const [paged, all, experiences, tours, both] = await Promise.all([
    pagedList({
      query,
      statuses: TOUR_STATUS_LIST,
      page: ({ skip, take }) =>
        Promise.all([db.tour.findMany({ where, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], skip, take }), db.tour.count({ where })]),
      countByStatus,
      toItem: toRow,
    }),
    db.tour.count(),
    db.tour.count({ where: ofType("experience") }),
    db.tour.count({ where: ofType("tour") }),
    db.tour.count({ where: ofBoth }),
  ]);
  return { ...paged, types: { all, tour: tours, experience: experiences, both } };
}

/** How many tours are published and how many are drafts, for the dashboard. */
export async function tourCounts(user: SessionUser): Promise<{ published: number; draft: number }> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const db = getDb();
  const [published, draft] = await Promise.all([db.tour.count({ where: { status: "published" } }), db.tour.count({ where: { status: "draft" } })]);
  return { published, draft };
}

/** Every tour (drafts too), A–Z by title. */
export async function tourOptions(user: SessionUser): Promise<TourOption[]> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const rows = await getDb().tour.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] });
  return rows.map((r) => ({ value: r.slug, label: `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}` }));
}

/** One tour for the edit screen (drafts too), or 404. */
export async function getTourAdmin(user: SessionUser, id: string): Promise<AdminTour> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a new tour as a draft, at the end of /tours/ unless a place is given. Its slug (address, with its code) can't be changed later. */
export async function createTour(user: SessionUser, raw: unknown): Promise<AdminTour> {
  if (!hasPermission(user, "tours:edit")) throw ApiError.forbidden();
  const body = createTourSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const tour = await checkForSave(body.data.tour);
  const { slug: name, ...content } = tour;
  // New tours get the client's address style: the name part staff wrote + "-t101" (21 Dec 2026).
  const slug = await codedAddress("tour", name);
  await assertTourAddressFree(slug, "tour");
  const db = getDb();
  const sortOrder = body.data.sortOrder ?? ((await db.tour.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + SORT_STEP;

  let row;
  try {
    row = await db.tour.create({
      data: { slug, status: "draft", content: asJson(content), title: content.title, sortOrder, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    // slug is the only unique column a new tour can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "A tour with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "tour.create",
    target: { type: "tour", id: row.id, label: content.title },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't on the website: nothing to refresh.
  return toAdmin(row);
}

/**
 * Saves the whole tour (and its place on /tours/ if given). `version` must match the
 * saved record, so two people editing at once can't silently overwrite each other (409 instead).
 */
export async function saveTour(user: SessionUser, id: string, raw: unknown): Promise<AdminTour> {
  if (!hasPermission(user, "tours:edit")) throw ApiError.forbidden();
  const body = saveTourSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const content = withoutSlug(await checkForSave({ ...(body.data.tour as object), slug: before.slug }));
  const sortOrder = body.data.sortOrder ?? before.sortOrder;

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let row;
  try {
    row = await getDb().tour.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), title: content.title, sortOrder, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this tour after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (sortOrder !== before.sortOrder) changes.push({ field: "sortOrder", before: String(before.sortOrder), after: String(sortOrder) });
  if (changes.length) {
    await recordAudit(user, { action: "tour.update", target: { type: "tour", id, label: content.title }, changes });
  }
  if (before.status === "published") refreshWebsite();
  return toAdmin(row);
}

/** Publishes or unpublishes (draft = hidden: its page answers 404 and its cards disappear). */
export async function setTourStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminTour> {
  if (!hasPermission(user, "tours:edit")) throw ApiError.forbidden();
  const body = tourStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show, or that suggests missing tours.
    await checkForSave({ ...(before.content as object), slug: before.slug }, "This tour has errors. Fix them before publishing.");
  }

  let row;
  try {
    row = await getDb().tour.update({ where: { id: before.id }, data: { status, updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    // Deleted between reading and saving.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No tour with this id.");
    throw error;
  }

  await recordAudit(user, {
    action: "tour.update",
    target: { type: "tour", id, label: titleOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshWebsite();
  return toAdmin(row);
}

/**
 * The checks every save and publish runs: the tour's own data (zod), then that every
 * picked "You might also like" tour exists (drafts allowed: the website skips unpublished
 * ones). Throws 422 with field errors.
 */
async function checkForSave(raw: unknown, message?: string): Promise<UnifiedTour> {
  const checked = checkTour(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  const slugs = checked.tour.related;
  if (slugs.length) {
    const db = getDb();
    // Experiences not moved into `tours` yet count too (scripts/switch-one-tour-list.ts).
    const [tours, experiences] = await Promise.all([
      db.tour.findMany({ where: { slug: { in: slugs } }, select: { slug: true } }),
      db.experience.findMany({ where: { slug: { in: slugs } }, select: { slug: true } }),
    ]);
    const found = new Set([...tours, ...experiences].map((t) => t.slug));
    const broken: Record<string, string> = {};
    slugs.forEach((slug, i) => {
      if (!found.has(slug)) broken[`related.${i}`] = `No tour with the address "${slug}".`;
    });
    if (Object.keys(broken).length) throw ApiError.validation(broken, message ?? "Some picked tours don't exist.");
  }
  // Ticks of deleted destinations and themes come off quietly; so do picks of deleted attractions.
  return checkWhereItShows(await linkDays(await linkStays(checked.tour, message)), "tour");
}

/**
 * Each package's days (16 Dec 2026): picks of deleted attractions come off quietly, and the
 * list of every picked attraction is rebuilt to match.
 */
function linkDays(tour: UnifiedTour): Promise<UnifiedTour> {
  return keepKnownAttractions(
    tour,
    (t) => t.packages.flatMap((p) => p.itinerary),
    (t, clean) => {
      const packages = t.packages.map((p) => ({ ...p, itinerary: p.itinerary.map(clean) }));
      return { ...t, packages, attractions: [...new Set(packages.flatMap((p) => p.itinerary.flatMap((d) => d.attractions)))] };
    },
  );
}

/**
 * Each package's stays (16 Dec 2026): the picked hotels must exist on Admin → Hotels. A stay
 * with hotels gets its older `name` and `stars` rewritten from them and its own photos dropped
 * (the hotels have theirs), as an experience's were.
 */
async function linkStays(tour: UnifiedTour, message?: string): Promise<UnifiedTour> {
  const linked = await linkStops(
    tour.packages.map((p, i) => ({ path: `packages.${i}.hotels`, stops: p.hotels.map((h) => ({ ...h, names: h.name })) })),
    stayName,
  );
  if (!linked.ok) throw ApiError.validation(linked.fields, message ?? "A picked hotel no longer exists.");
  return {
    ...tour,
    packages: tour.packages.map((p, i) => ({
      ...p,
      hotels: linked.lists[i]!.map(({ names, ...h }) => {
        if (!h.hotels.length) return { ...h, name: names };
        const rest = { ...h, name: names, images: [] } as typeof h & { name: string };
        delete rest.image;
        delete rest.stars;
        const stars = linked.stars.get(h.hotels[0]!);
        return stars ? { ...rest, stars } : rest;
      }),
    })),
  };
}

async function findById(id: string): Promise<StoredTour> {
  if (!isUuid(id)) throw ApiError.notFound("No tour with this id.");
  const row = await getDb().tour.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No tour with this id.");
  return row;
}

const titleOf = (t: StoredTour) => String((t.content as { title?: unknown } | null)?.title ?? t.slug);

/** The lowest price above 0 of any package, written as "38,750"; "" when none. Reads either shape. */
function firstPrice(c: { price?: { tiers?: { amount?: unknown }[] }; packages?: { priceOptions?: { price?: unknown }[] }[] }): string {
  const amounts = [
    ...(c.price?.tiers ?? []).map((t) => t?.amount),
    ...(c.packages ?? []).flatMap((p) => (p?.priceOptions ?? []).map((o) => o?.price)),
  ].filter((a): a is number => typeof a === "number" && a > 0);
  return amounts.length ? formatAmount(Math.min(...amounts)) : "";
}

function toRow(t: StoredTour): AdminTourRow {
  const c = (t.content ?? {}) as { type?: unknown; bothTypes?: unknown; duration?: { value?: unknown; label?: unknown } | null };
  // One-tour shape: `label` is the text ("5 Days / 4 Nights"); the older shape keeps it in `value`.
  const duration = c.type ? c.duration?.label : c.duration?.value;
  return {
    id: t.id,
    slug: t.slug,
    title: titleOf(t),
    status: statusOf(t.status),
    type: c.type === "experience" ? "experience" : "tour",
    both: c.bothTypes === true,
    duration: typeof duration === "string" ? duration : "",
    price: firstPrice(t.content as Parameters<typeof firstPrice>[0]),
    sortOrder: t.sortOrder,
    updatedAt: t.updatedAt.toISOString(),
    updatedBy: t.updatedByName,
  };
}

function toAdmin(t: StoredTour): AdminTour {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(t.content as object), slug: t.slug };
  const parsed = unifiedTourSchema.safeParse(raw);
  return {
    id: t.id,
    slug: t.slug,
    status: statusOf(t.status),
    sortOrder: t.sortOrder,
    // Converted to today's shape even when it fails, so the form's fields line up.
    tour: parsed.success ? parsed.data : (toUnifiedTour(raw) as UnifiedTour),
    // The "someone else saved first" check sends this back with the next save.
    version: t.updatedAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    updatedBy: t.updatedByName,
  };
}

/** What is stored in `content`: the tour without its slug (kept beside it). */
function withoutSlug(tour: UnifiedTour): Content {
  const content: Partial<UnifiedTour> = { ...tour };
  delete content.slug;
  return content as Content;
}
