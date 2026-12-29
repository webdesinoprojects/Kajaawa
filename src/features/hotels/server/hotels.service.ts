import { ADMIN_PATHS } from "@/config/admin";
import "server-only";
import { revalidateTag } from "next/cache";
import { HOTEL_TYPES, hotelSlugFrom, type Hotel, type HotelType } from "@/content/hotels/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { contentChanges } from "@/server/content/content-changes";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { HOTEL_STATUS_LIST, checkHotel, createHotelSchema, hotelStatusSchema, issueFields, saveHotelSchema, type AdminHotelStatus } from "../hotels-admin.schema";
import type { AdminHotel, AdminHotelRow } from "../hotels-admin.types";
import type { HotelChoice } from "../components/hotel-picker";

/**
 * Hotels as their own records (decided 16 Dec 2026): Admin → Hotels reads and changes the
 * `hotels` table, one row each. The whole hotel minus its slug is one JSON column (`content`),
 * checked by zod on every save and read; `name` and `place` are copies for the admin list and
 * the tour editor's picker. Permissions are the tours ones (hotels belong to tour packages).
 *
 * The slug is what packages store to point at a hotel. It is made from the name when the
 * hotel is added (with "-2", "-3"… if taken) and never changed, so renaming a hotel keeps
 * every package's link. New ones start as drafts: a draft shows on tour pages as its plain
 * name, like a hotel without photos.
 */

/** Cache tag on every website read of hotels (tour and experience pages, from phase 5). */
export const HOTELS_TAG = "hotels";

type StoredHotel = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  name: string;
  place: string;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Content = Omit<Hotel, "slug">;

/** `content` as Prisma's JSON input type (it is plain JSON: checked by zod). */
const asJson = (content: unknown) => content as Prisma.InputJsonValue;

const statusOf = (s: string): AdminHotelStatus => ((HOTEL_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminHotelStatus) : "draft");

/** After any change to a published hotel: the tour and experience pages showing it update at once. */
function refreshWebsite(): void {
  revalidateTag(HOTELS_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of hotels for the admin list, with a count per status. A–Z by name. */
export async function listHotelsAdmin(user: SessionUser, query: ListQuery<AdminHotelStatus>): Promise<Paged<AdminHotelRow>> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["name", "place", "slug"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.hotel.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: HOTEL_STATUS_LIST,
    page: ({ skip, take }) => Promise.all([db.hotel.findMany({ where, orderBy: [{ name: "asc" }, { place: "asc" }, { id: "asc" }], skip, take }), db.hotel.count({ where })]),
    countByStatus,
    toItem: toRow,
  });
}

/**
 * Every hotel (drafts too, marked) for the tour editor's picker: name, place, and whether it
 * has photos yet. No permission check: the editor's page has already checked tours:view.
 */
export async function hotelChoices(): Promise<HotelChoice[]> {
  const rows = await getDb().hotel.findMany({ select: { slug: true, name: true, place: true, status: true, content: true }, orderBy: [{ name: "asc" }, { place: "asc" }] });
  return rows.map((r) => {
    const content = (r.content ?? {}) as { image?: { src?: unknown }; stars?: unknown; type?: unknown };
    return {
      slug: r.slug,
      name: r.name || r.slug,
      place: r.place,
      draft: r.status !== "published",
      photos: Boolean(content.image?.src),
      // For the Stays filters (18 Dec 2026).
      stars: typeof content.stars === "number" ? content.stars : null,
      type: HOTEL_TYPES.some((t) => t.id === content.type) ? (content.type as HotelType) : "hotel",
    };
  });
}

/**
 * The tours whose packages stay at a hotel (drafts too), for "Used in N tours" on its screen:
 * each tour with the packages and places that pick it. No permission check (see above).
 */
export async function toursUsingHotel(slug: string): Promise<{ id: string; kind: "tour" | "experience"; title: string; draft: boolean; where: string[]; href: string }[]> {
  const db = getDb();
  const [tours, experiences] = await Promise.all([
    db.tour.findMany({ select: { id: true, slug: true, title: true, status: true, content: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.experience.findMany({ select: { id: true, slug: true, status: true, content: true }, orderBy: { slug: "asc" } }),
  ]);
  type Stop = { place?: string; hotels?: string[] };
  const where = (groups: { name?: string; stops?: Stop[] }[]) =>
    groups.flatMap((g) => (g.stops ?? []).filter((s) => s.hotels?.includes(slug)).map((s) => `${g.name || "Package"}, ${s.place || "a stop"}`));
  return [
    ...tours.flatMap((r) => {
      // Either shape: the one-tour shape's packages (18 Dec 2026), or the older price list.
      const c = r.content as { type?: string; packages?: { name?: string; hotels?: Stop[] }[]; price?: { tiers?: { name?: string; stays?: Stop[] }[] } } | null;
      const groups = c?.packages ? c.packages.map((p) => ({ name: p.name, stops: p.hotels })) : (c?.price?.tiers ?? []).map((t) => ({ name: t.name, stops: t.stays }));
      const w = where(groups);
      return w.length ? [{ id: r.id, kind: c?.type === "experience" ? ("experience" as const) : ("tour" as const), title: r.title || r.slug, draft: r.status !== "published", where: w, href: `${ADMIN_PATHS.tours}${r.id}/` }] : [];
    }),
    // Experiences not moved into the tour list yet (16 Dec 2026; moved ones are listed above).
    ...experiences.filter((r) => !tours.some((t) => t.slug === r.slug)).flatMap((r) => {
      const c = r.content as { title?: string; packages?: { name?: string; hotels?: Stop[] }[] } | null;
      const w = where((c?.packages ?? []).map((p) => ({ name: p.name, stops: p.hotels })));
      return w.length ? [{ id: r.id, kind: "experience" as const, title: c?.title || r.slug, draft: r.status !== "published", where: w, href: `${ADMIN_PATHS.experiences}${r.id}/` }] : [];
    }),
  ];
}

/** One hotel for the edit screen (drafts too), or 404. */
export async function getHotelAdmin(user: SessionUser, id: string): Promise<AdminHotel> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a new hotel as a draft. Its slug is made from its name and never changes. */
export async function createHotel(user: SessionUser, raw: unknown): Promise<AdminHotel> {
  if (!hasPermission(user, "tours:edit_own")) throw ApiError.forbidden();
  const body = createHotelSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  // The slug isn't typed: it comes from the name (checked with a stand-in until then).
  const { content } = checkForSave({ ...(body.data.hotel as object), slug: "new" });
  const db = getDb();
  const base = hotelSlugFrom(content.name);
  const taken = new Set((await db.hotel.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((h) => h.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  let doc;
  try {
    doc = await db.hotel.create({
      data: { slug, status: "draft", content: asJson(content), name: content.name, place: content.place, createdById: user.id, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    // Two people adding the same name at the same moment.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.conflict("Another hotel with this name was just added. Save again.");
    throw error;
  }

  await recordAudit(user, {
    action: "hotel.create",
    target: { type: "hotel", id: doc.id, label: content.name },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft shows nowhere new: nothing to refresh.
  return toAdmin(doc);
}

/**
 * Saves the whole hotel. `version` must match the saved record, so two people editing at
 * once can't silently overwrite each other (409 instead). The slug is kept as saved.
 */
export async function saveHotel(user: SessionUser, id: string, raw: unknown): Promise<AdminHotel> {
  if (!hasPermission(user, "tours:edit_own")) throw ApiError.forbidden();
  const body = saveHotelSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "tours", before.createdById);
  const { content } = checkForSave({ ...(body.data.hotel as object), slug: before.slug });

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  // Saved only if nobody saved since this version was read. No match → Prisma P2025.
  let doc;
  try {
    doc = await getDb().hotel.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), name: content.name, place: content.place, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this hotel after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) await recordAudit(user, { action: "hotel.update", target: { type: "hotel", id, label: content.name }, changes });
  if (before.status === "published") refreshWebsite();
  return toAdmin(doc);
}

/** Publishes or unpublishes (draft = shown on tour pages as its plain name only). */
export async function setHotelStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminHotel> {
  if (!hasPermission(user, "tours:edit_own")) throw ApiError.forbidden();
  const body = hotelStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  assertCanChange(user, "tours", before.createdById);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show.
    const checked = checkHotel({ ...(before.content as object), slug: before.slug });
    if (!checked.ok) throw ApiError.validation(checked.fields, "This hotel has errors. Fix them before publishing.");
  }

  let doc;
  try {
    doc = await getDb().hotel.update({ where: { id: before.id }, data: { status, updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No hotel with this id.");
    throw error;
  }

  await recordAudit(user, {
    action: "hotel.update",
    target: { type: "hotel", id, label: before.name || before.slug },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshWebsite();
  return toAdmin(doc);
}

/** The checks every save runs (zod); repeated facilities and photos come off quietly. */
function checkForSave(raw: unknown): { slug: string; content: Content } {
  const checked = checkHotel(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields);
  const { slug, ...content } = checked.hotel;
  const images = content.images.filter((img, i, all) => img.src !== content.image?.src && all.findIndex((o) => o.src === img.src) === i);
  return { slug, content: { ...content, images, facilities: [...new Set(content.facilities)] } };
}

async function findById(id: string): Promise<StoredHotel> {
  if (!isUuid(id)) throw ApiError.notFound("No hotel with this id.");
  const doc = await getDb().hotel.findUnique({ where: { id } });
  if (!doc) throw ApiError.notFound("No hotel with this id.");
  return doc;
}

function toRow(d: StoredHotel): AdminHotelRow {
  const c = (d.content ?? {}) as Partial<Content>;
  const cover = typeof c.image?.src === "string" ? c.image.src : "";
  return {
    id: d.id,
    slug: d.slug,
    name: d.name || d.slug,
    place: d.place,
    type: c.type ?? "hotel",
    ...(typeof c.stars === "number" && { stars: c.stars }),
    photos: (cover ? 1 : 0) + (Array.isArray(c.images) ? c.images.length : 0),
    status: statusOf(d.status),
    image: cover,
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

function toAdmin(d: StoredHotel): AdminHotel {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(d.content as object), slug: d.slug };
  const checked = checkHotel(raw);
  return {
    id: d.id,
    slug: d.slug,
    status: statusOf(d.status),
    hotel: checked.ok ? checked.hotel : (raw as Hotel),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
    createdById: d.createdById,
  };
}
