import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { cabPath } from "@/content/cabs/slugs";
import { destinationSchema, type Destination, type HubCabCard } from "@/content/destinations/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { CAB_PAGES_TAG, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { EXPERIENCES_TAG, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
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
import type { AdminDestination, AdminDestinationRow } from "../destinations-admin.types";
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
 * (destination-references.ts). When it is read they are never errors: a tour listing
 * whose experience isn't published, or a cab card whose /cars/ page doesn't exist, is
 * just left out, so a card never leads to a 404.
 */

/** Cache tag on every website read of destinations. */
export const DESTINATIONS_TAG = "destinations";

const SLUG = /^[a-z0-9-]+$/;

/** A published destination as menus, search and the proxy need it. */
export type LiveDestination = { slug: string; name: string; attractions: string[] };

/**
 * One published destination, or null (unknown slug, draft, or data that fails the
 * check). Listings come back sorted by `rank`, and only those whose experience is
 * published; cab cards only for cab pages that exist. Tagged with experiences too:
 * publishing or unpublishing an experience changes which listings show.
 */
export async function getDestination(slug: string): Promise<Destination | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG);
  if (!SLUG.test(slug)) return null;
  const row = await getDb().destination.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  if (!row) return null;
  const destination = parse(slug, row.content);
  if (!destination) return null;
  const live = new Set(await listLiveExperienceSlugs());
  const listings = destination.listings.filter((l) => live.has(l.experience)).sort((a, b) => a.rank - b.rank);
  // Cab cards whose page is a draft or gone are left out, so no card leads to a 404.
  const cabPages = new Set(await listLiveCabSlugs());
  const cabs = destination.cabs.filter((c) => cabPages.has(c.slug));
  return { ...destination, listings, cabs };
}

/** The hub's cab routes as cards. Titles come from the cab pages themselves (their title, the h1). */
export async function getHubCabs(destination: Destination): Promise<HubCabCard[]> {
  const pages = await Promise.all(destination.cabs.map((c) => getCabPage(c.slug)));
  return destination.cabs.flatMap((c, i) => {
    const page = pages[i];
    if (!page) return [];
    return [{ slug: c.slug, title: page.title, href: cabPath(c.slug), image: c.image, fare: c.fare, themes: c.themes }];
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
function parse(slug: string, content: unknown): Destination | null {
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

type Content = Omit<Destination, "slug">;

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
 * What the editor's pickers offer: every experience (drafts too) a tour listing can
 * open, and every /cars/ page a cab card can open (drafts too, marked; titles are the pages' h1).
 * Needs destinations:view only, so editing destinations doesn't need experience access.
 */
export async function destinationLinkOptions(user: SessionUser): Promise<{ experiences: { value: string; label: string }[]; cabPages: { value: string; label: string }[] }> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const [rows, cabRows] = await Promise.all([
    db.experience.findMany({ select: { slug: true, title: true, status: true }, orderBy: { slug: "asc" } }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true }, orderBy: { slug: "asc" } }),
  ]);
  const label = (r: { slug: string; title: string; status: string }) => `${r.title || r.slug}${r.status === "draft" ? " (draft)" : ""}`;
  return {
    experiences: rows.map((r) => ({ value: r.slug, label: label(r) })),
    cabPages: cabRows.map((r) => ({ value: r.slug, label: label(r) })),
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
 * links to other pages (every listing's experience exists, every cab card's /cars/
 * page exists). Throws 422 with field errors.
 */
async function checkForSave(raw: unknown, message?: string): Promise<Destination> {
  const checked = checkDestination(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  // Drafts count: the website leaves out cards whose page isn't published.
  const db = getDb();
  const [experiences, cabPages] = await Promise.all([
    db.experience.findMany({ select: { slug: true } }),
    db.cabPage.findMany({ select: { slug: true } }),
  ]);
  const broken = checkDestinationReferences(checked.destination, {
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
  const c = (d.content ?? {}) as Partial<Destination>;
  return {
    id: d.id,
    slug: d.slug,
    name: nameOf(d),
    status: statusOf(d.status),
    listingCount: Array.isArray(c.listings) ? c.listings.length : 0,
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
    destination: parsed.success ? parsed.data : (raw as Destination),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

/** What is stored in `content`: the destination without its slug (kept beside it). */
function withoutSlug(destination: Destination): Content {
  const content: Partial<Destination> = { ...destination };
  delete content.slug;
  return content as Content;
}
