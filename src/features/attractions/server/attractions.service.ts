import "server-only";
import { codedAddress } from "@/server/content/address-code";
import { revalidateTag } from "next/cache";
import { hasAddressCode } from "@/content/address-codes";
import { mainDestinationOf, storedAttraction, type Attraction } from "@/content/attractions/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { DESTINATIONS_TAG } from "@/features/destinations/server/destinations.service";
import { getThemeLists } from "@/features/settings/server/settings.service";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  ATTRACTION_STATUS_LIST,
  attractionStatusSchema,
  checkAttraction,
  checkAttractionDraft,
  createAttractionSchema,
  issueFields,
  saveAttractionSchema,
  type AdminAttractionStatus,
} from "../attractions-admin.schema";
import type { AdminAttraction, AdminAttractionRow } from "../attractions-admin.types";
import { destinationCopy } from "./attractions.copy";
import { ATTRACTIONS_TAG } from "./attractions.read";
import { inDestination } from "./in-destination";

/**
 * Attractions as their own records (decided 16 Dec 2026): Admin → Attractions reads and
 * changes the `attractions` table, one row each. The whole attraction minus its slug and
 * destination is one JSON column (`content`), checked by zod on every save and read; `name`
 * is a copy of content.name for the admin list. Permissions are the destinations ones.
 *
 * Fixed after the first save: the address (slug). Its destinations can change (1 Jan 2027, client
 * request); only an earlier attraction, whose address contains its main destination, keeps that
 * one. New ones start as drafts.
 *
 * The destination's copy. This code's website reads the attractions table
 * (attractions.read.ts), but until this work is deployed the live site's older code (same
 * database) reads attractions from inside each destination. So every save and publish here
 * also rewrites that destination's `attractions` with its published attractions, in the
 * website's order (`writeDestinationCopy`). Remove after deploy (TODO.md).
 */

type StoredAttraction = {
  id: string;
  slug: string;
  destinationSlug: string;
  status: string;
  content: unknown;
  name: string;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Content = Omit<Attraction, "slug" | "destination">;

/** `content` as Prisma's JSON input type (it is plain JSON: checked by zod). */
const asJson = (content: unknown) => content as Prisma.InputJsonValue;

const statusOf = (s: string): AdminAttractionStatus => ((ATTRACTION_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminAttractionStatus) : "draft");

/** After any change to a published attraction: its pages and its destination's pages show it at once. */
function refreshWebsite(): void {
  revalidateTag(ATTRACTIONS_TAG, { expire: 0 });
  revalidateTag(DESTINATIONS_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of attractions for the admin list, with a count per status. Newest first. */
export async function listAttractionsAdmin(user: SessionUser, query: ListQuery<AdminAttractionStatus>): Promise<Paged<AdminAttractionRow>> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const db = getDb();
  const destinations = await db.destination.findMany({ select: { slug: true, name: true } });
  const names = new Map(destinations.map((d) => [d.slug, d.name]));
  // A destination's name finds every attraction listed in it.
  const q = query.q.toLowerCase();
  const searched = q ? [...(containsAny(query.q, ["slug", "name"]).OR ?? []), ...destinations.filter((d) => d.name.toLowerCase().includes(q) || d.slug.includes(q)).map((d) => inDestination(d.slug))] : [];
  const where = { ...(query.status !== "all" ? { status: query.status } : {}), ...(searched.length ? { OR: searched } : {}) };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.attraction.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: ATTRACTION_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) => Promise.all([db.attraction.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.attraction.count({ where })]),
    countByStatus,
    toItem: (d: StoredAttraction) => toRow(d, names),
  });
}

/** One attraction for the edit screen (drafts too), or 404. */
export async function getAttractionAdmin(user: SessionUser, id: string): Promise<AdminAttraction> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Every attraction of one destination (drafts too), newest first, for its Attractions tab. */
export async function attractionsOfDestination(
  user: SessionUser,
  destinationSlug: string,
): Promise<{ id: string; slug: string; name: string; place: string; status: AdminAttractionStatus; createdAt: string }[]> {
  if (!hasPermission(user, "destinations:view")) throw ApiError.forbidden();
  const rows = await getDb().attraction.findMany({
    where: inDestination(destinationSlug),
    select: { id: true, slug: true, name: true, status: true, content: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name || r.slug, place: String((r.content as { place?: unknown } | null)?.place ?? ""), status: statusOf(r.status), createdAt: r.createdAt.toISOString() }));
}

/** Adds a new attraction as a draft. Its address can't be changed later. */
export async function createAttraction(user: SessionUser, raw: unknown): Promise<AdminAttraction> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = createAttractionSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { slug: name, destination, content } = await checkForSave(body.data.attraction, true);
  const db = getDb();
  // New attractions get the client's address style: the name part staff wrote + "-a101" (21 Dec 2026).
  const slug = await codedAddress("attraction", name);

  let doc;
  try {
    doc = await db.attraction.create({
      data: { slug, destinationSlug: destination, status: "draft", content: asJson(content), name: content.name, createdById: user.id, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    // slug is the only unique column a new attraction can clash on (unique across every destination).
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "An attraction with this address already exists, in this or another destination." });
    throw error;
  }

  await recordAudit(user, {
    action: "attraction.create",
    target: { type: "attraction", id: doc.id, label: content.name },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't on the website: nothing to refresh.
  return toAdmin(doc);
}

/**
 * Saves the whole attraction. `version` must match the saved record, so two people editing
 * at once can't silently overwrite each other (409 instead). The address is kept as saved,
 * whatever the body carries.
 */
export async function saveAttraction(user: SessionUser, id: string, raw: unknown): Promise<AdminAttraction> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = saveAttractionSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "destinations", before.createdById);
  const { destination, content } = await checkForSave({ ...(body.data.attraction as object), slug: before.slug }, before.status !== "published");
  if (destination !== before.destinationSlug && !hasAddressCode(before.slug, "attraction")) {
    throw ApiError.validation({ destinations: "Its page address contains its main destination, so that one has to stay ticked and main." });
  }

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let doc;
  try {
    doc = await getDb().attraction.update({
      where: { id: before.id, updatedAt: version },
      data: { destinationSlug: destination, content: asJson(content), name: content.name, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this attraction after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const was = destinationsOf(before);
  const changes = contentChanges({ ...(before.content as Record<string, unknown>), destinations: was }, content);
  if (destination !== before.destinationSlug) changes.push({ field: "main destination", before: before.destinationSlug, after: destination });
  if (changes.length) {
    await recordAudit(user, { action: "attraction.update", target: { type: "attraction", id, label: content.name }, changes });
  }
  if (before.status === "published") {
    // Those it was taken off too.
    for (const d of new Set([...was, ...content.destinations])) await writeDestinationCopy(d);
    refreshWebsite();
  }
  return toAdmin(doc);
}

/** Publishes or unpublishes (draft = off the website: its page answers 404). */
export async function setAttractionStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminAttraction> {
  if (!hasPermission(user, "destinations:edit_own")) throw ApiError.forbidden();
  const body = attractionStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  assertCanChange(user, "destinations", before.createdById);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show.
    const checked = checkAttraction(storedAttraction(before));
    if (!checked.ok) throw ApiError.validation(checked.fields, "This attraction isn't ready to publish. Fill in the fields below first.");
  }

  const doc = await ifUnchanged("attraction", getDb().attraction.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name } }));

  await recordAudit(user, {
    action: "attraction.update",
    target: { type: "attraction", id, label: before.name || before.slug },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  for (const d of destinationsOf(before)) await writeDestinationCopy(d);
  refreshWebsite();
  return toAdmin(doc);
}

/**
 * The checks every save runs (zod), then: theme ticks no longer on the attraction list
 * (Admin → Themes) come off quietly, like a destination save did; repeats go too. `destination`
 * is its main one, worked out from the ticked ones ("" on a draft with none yet). `draft`: it may
 * have empty boxes.
 */
async function checkForSave(raw: unknown, draft: boolean): Promise<{ slug: string; destination: string; content: Content }> {
  const checked = draft ? checkAttractionDraft(raw) : checkAttraction(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields);
  const known = new Set((await getThemeLists()).attractions.map((t) => t.id));
  const ticked = [...new Set(checked.attraction.destinations)];
  const exist = new Set((await getDb().destination.findMany({ where: { slug: { in: ticked } }, select: { slug: true } })).map((d) => d.slug));
  const gone = ticked.find((d) => !exist.has(d));
  if (gone) throw ApiError.validation({ destinations: `The destination "${gone}" doesn't exist. Untick it.` });
  const destination = mainDestinationOf(checked.attraction);
  const { slug, ...rest } = checked.attraction;
  // The main destination is a column of its own, and `home` is only the website's.
  const content: Content & { destination?: string } = { ...rest };
  delete content.destination;
  delete content.home;
  return { slug, destination, content: { ...content, destinations: ticked, themes: [...new Set(content.themes)].filter((t) => known.has(t)) } };
}

/**
 * Rewrites a destination's own copy of its attractions (attractions.copy.ts). The
 * destination's "last saved" stays as it was, so nobody editing it gets a "someone else
 * saved" message for this. Until deploy only (see the top of this file).
 */
async function writeDestinationCopy(destinationSlug: string): Promise<void> {
  const db = getDb();
  const destination = await db.destination.findUnique({ where: { slug: destinationSlug }, select: { id: true, content: true, updatedAt: true } });
  if (!destination) return;
  const content = destination.content as { attractionOrder?: unknown } & Record<string, unknown>;
  const order = Array.isArray(content.attractionOrder) ? content.attractionOrder.map(String) : [];
  const attractions = await destinationCopy(destinationSlug, order);
  await db.destination.update({ where: { id: destination.id }, data: { content: asJson({ ...content, attractions }), updatedAt: destination.updatedAt } });
}

/** Every destination that lists it, as saved. */
const destinationsOf = (d: StoredAttraction) => storedAttraction(d).destinations as string[];

async function findById(id: string): Promise<StoredAttraction> {
  if (!isUuid(id)) throw ApiError.notFound("No attraction with this id.");
  const doc = await getDb().attraction.findUnique({ where: { id } });
  if (!doc) throw ApiError.notFound("No attraction with this id.");
  return doc;
}

function toRow(d: StoredAttraction, names: Map<string, string>): AdminAttractionRow {
  const c = (d.content ?? {}) as Partial<Content>;
  return {
    id: d.id,
    slug: d.slug,
    name: d.name || d.slug,
    place: typeof c.place === "string" ? c.place : "",
    destinations: [...new Set([d.destinationSlug, ...destinationsOf(d)])].filter(Boolean).map((slug) => names.get(slug) ?? slug),
    status: statusOf(d.status),
    image: typeof c.image?.src === "string" ? c.image.src : "",
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

function toAdmin(d: StoredAttraction): AdminAttraction {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = storedAttraction(d);
  const checked = checkAttractionDraft(raw);
  return {
    id: d.id,
    slug: d.slug,
    status: statusOf(d.status),
    attraction: checked.ok ? checked.attraction : (raw as unknown as Attraction),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
    createdById: d.createdById,
  };
}
