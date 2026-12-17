import "server-only";
import { linkStops, stayName } from "@/features/hotels/server/hotel-links";
import { checkWhereItShows } from "@/features/destinations/server/where-it-shows";
import { keepKnownAttractions } from "@/features/attractions/server/day-attractions";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { experienceSchema, type Experience, type ExperienceCard, type PackageHotel } from "@/content/experiences/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { contentChanges } from "@/server/content/content-changes";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { assertTourAddressFree } from "@/server/content/tour-address";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import {
  checkExperience,
  createExperienceSchema,
  EXPERIENCE_STATUS_LIST,
  experienceStatusSchema,
  issueFields,
  saveExperienceSchema,
  type AdminExperienceStatus,
} from "../experiences-admin.schema";
import type { AdminExperience, AdminExperienceRow } from "../experiences-admin.types";
import { fromPrice, toCard } from "../pricing";
import { badgeOf } from "@/content/labels/schema";
import { getLabels } from "@/features/settings/server/settings.service";

/**
 * Experiences: what the website reads, and what the admin changes. Stored in
 * PostgreSQL (`experiences`, via Prisma): the whole experience minus its slug is
 * one JSON column (`content`), checked by zod on every save and every read.
 * `title` and `location` are copies of content.title / content.location.name, set
 * on every save, so the admin list can search them.
 *
 * Website reads are cached ("use cache") and tagged `experiences`. Every admin
 * save expires that tag, so the pages show the change on the next visit, with no
 * rebuild. The cache also refreshes itself every hour, which picks up changes made
 * outside the admin (the import script).
 */

/** Cache tag on every website read of experiences. */
export const EXPERIENCES_TAG = "experiences";

const SLUG = /^[a-z0-9-]+$/;

// ─── Website ─────────────────────────────────────────────────────────────────

/** One published experience, or null (unknown slug, draft, or data that fails the check). */
export async function getExperience(slug: string): Promise<Experience | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  if (!SLUG.test(slug)) return null;
  const doc = await getDb().experience.findUnique({ where: { slug, status: "published" }, select: { content: true } });
  if (!doc) return null;
  const parsed = experienceSchema.safeParse({ ...(doc.content as object), slug });
  if (!parsed.success) {
    // Saved data is checked on every save, so this means someone edited the database by hand.
    console.error(`[experiences] "${slug}" fails the experience check and is hidden:`, issueFields(parsed.error));
    return null;
  }
  return parsed.data;
}

/** Slugs of every published experience, A–Z. */
export async function listLiveExperienceSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  const docs = await getDb().experience.findMany({ where: { status: "published" }, select: { slug: true }, orderBy: { slug: "asc" } });
  return docs.map((d) => d.slug);
}

/** Cards for the given slugs, skipping unknown and unpublished ones, in the given order. */
export async function getExperienceCards(slugs: readonly string[]): Promise<ExperienceCard[]> {
  const [items, labels] = await Promise.all([Promise.all(slugs.map((s) => getExperience(s))), getLabels()]);
  return items
    .filter((e): e is Experience => e !== null)
    .map((e) => {
      const badge = badgeOf(e.labels, labels);
      return { ...toCard(e), ...(badge && { badge }) };
    });
}

/** After any change: the website's cached experiences are dropped at once. */
function refreshWebsite(): void {
  revalidateTag(EXPERIENCES_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

type StoredExperience = {
  id: string;
  slug: string;
  status: string;
  content: unknown;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The columns copied out of `content` on every save, so the admin list can search them. */
function searchColumns(content: Omit<Experience, "slug">): { title: string; location: string } {
  return { title: content.title, location: content.location?.name ?? "" };
}

/** `content` as Prisma's JSON input type (it is plain JSON: checked by zod). */
const asJson = (content: Omit<Experience, "slug">) => content as unknown as Prisma.InputJsonValue;

const statusOf = (s: string): AdminExperienceStatus => ((EXPERIENCE_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminExperienceStatus) : "draft");

/** How many experiences are published and how many are drafts, for the dashboard. */
export async function experienceCounts(user: SessionUser): Promise<{ published: number; draft: number }> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  const db = getDb();
  const [published, draft] = await Promise.all([db.experience.count({ where: { status: "published" } }), db.experience.count({ where: { status: "draft" } })]);
  return { published, draft };
}

/** One page of experiences for the admin list, with a count per status. */
export async function listExperiencesAdmin(user: SessionUser, query: ListQuery<AdminExperienceStatus>): Promise<Paged<AdminExperienceRow>> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["slug", "title", "location"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.experience.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: EXPERIENCE_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.experience.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.experience.count({ where })]),
    countByStatus,
    toItem: toRow,
  });
}

/** Every experience's slug and title (drafts too), A–Z, for "related" hints in the editor. */
export async function experienceOptions(
  user: SessionUser
): Promise<{ slug: string; title: string }[]> {

  if (!hasPermission(user, "experiences:view")) 
    throw ApiError.forbidden();
  const docs = await getDb().experience.findMany({ 
    select: { slug: true, title: true }, 
    orderBy: { slug: "asc" } 
  });
  return docs.map((d) => ({ 
    slug: d.slug, 
    title: d.title || d.slug 
  }));
}

/** One experience for the edit screen (drafts too), or 404. */
export async function getExperienceAdmin(user: SessionUser, id: string): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  const doc = await findById(id);
  return toAdmin(doc);
}

/** Adds a new experience as a draft. Its slug can't be changed later. */
export async function createExperience(user: SessionUser, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = createExperienceSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const checked = checkExperience(body.data.experience);
  if (!checked.ok) throw ApiError.validation(checked.fields);
  // Ticks of deleted destinations and themes come off quietly.
  const { slug, ...content } = await checkWhereItShows(await linkDays(await linkStays(checked.experience)), "experience");
  await assertTourAddressFree(slug, "experience");

  let doc;
  try {
    doc = await getDb().experience.create({
      data: { slug, status: "draft", content: asJson(content), ...searchColumns(content), updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    // slug is the only unique column a new experience can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "An experience with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "experience.create",
    target: { type: "experience", id: doc.id, label: content.title },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't shown, but the list of live slugs is unaffected either way; nothing to refresh.
  return toAdmin(doc);
}

/**
 * Saves the whole experience. `version` must match the saved record, so two
 * people editing at once can't silently overwrite each other (409 instead).
 */
export async function saveExperience(user: SessionUser, id: string, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = saveExperienceSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  const { slug } = before;
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const checked = checkExperience({ ...(body.data.experience as object), slug });
  if (!checked.ok) throw ApiError.validation(checked.fields);
  const content = withoutSlug(await checkWhereItShows(await linkDays(await linkStays(checked.experience)), "experience"));

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  // Saved only if nobody saved since this version was read (updated_at is stored to the
  // millisecond, exactly what the version string holds). No match → Prisma P2025.
  let doc;
  try {
    doc = await getDb().experience.update({
      where: { id: before.id, updatedAt: version },
      data: { content: asJson(content), ...searchColumns(content), updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this experience after you opened it. Reload the page to see their changes, then make yours again.");
    }
    throw error;
  }

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) {
    await recordAudit(user, { action: "experience.update", target: { type: "experience", id, label: content.title }, changes });
  }
  if (before.status === "published") refreshWebsite();
  return toAdmin(doc);
}

/** Publishes or unpublishes (draft = hidden from the website, its URL answers 404). */
export async function setExperienceStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = experienceStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show.
    const checked = checkExperience({ ...(before.content as object), slug: before.slug });
    if (!checked.ok) throw ApiError.validation(checked.fields, "This experience has errors. Fix them before publishing.");
  }

  let doc;
  try {
    doc = await getDb().experience.update({ where: { id: before.id }, data: { status, updatedById: user.id, updatedByName: user.name } });
  } catch (error) {
    // Deleted between reading and saving.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No experience with this id.");
    throw error;
  }

  await recordAudit(user, {
    action: "experience.update",
    target: { type: "experience", id, label: titleOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshWebsite();
  return toAdmin(doc);
}

async function findById(id: string): Promise<StoredExperience> {
  if (!isUuid(id)) throw ApiError.notFound("No experience with this id.");
  const doc = await getDb().experience.findUnique({ where: { id } });
  if (!doc) throw ApiError.notFound("No experience with this id.");
  return doc;
}

const titleOf = (d: StoredExperience) => String((d.content as { title?: unknown } | null)?.title ?? d.slug);

function toRow(d: StoredExperience): AdminExperienceRow {
  const c = (d.content ?? {}) as Partial<Experience>;
  return {
    id: d.id,
    slug: d.slug,
    title: titleOf(d),
    location: c.location?.name ?? "",
    status: statusOf(d.status),
    packageCount: Array.isArray(c.packages) ? c.packages.length : 0,
    fromPrice: Array.isArray(c.packages) ? fromPrice({ packages: c.packages }).price : 0,
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

function toAdmin(d: StoredExperience): AdminExperience {
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(d.content as object), slug: d.slug };
  const parsed = experienceSchema.safeParse(raw);
  return {
    id: d.id,
    slug: d.slug,
    status: statusOf(d.status),
    experience: parsed.success ? parsed.data : (raw as Experience),
    // The "someone else saved first" check sends this back with the next save.
    version: d.updatedAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    updatedBy: d.updatedByName,
  };
}

/** What is stored in `content`: the experience without its slug (kept beside it). */
function withoutSlug(experience: Experience): Omit<Experience, "slug"> {
  const content: Partial<Experience> = { ...experience };
  delete content.slug;
  return content as Omit<Experience, "slug">;
}

/**
 * Each package's days (16 Dec 2026): picks of deleted attractions come off quietly, and the
 * list of every picked attraction is rebuilt to match.
 */
function linkDays(experience: Experience): Promise<Experience> {
  return keepKnownAttractions(
    experience,
    (e) => e.packages.flatMap((p) => p.itinerary),
    (e, clean) => {
      const packages = e.packages.map((p) => ({ ...p, itinerary: p.itinerary.map(clean) }));
      return { ...e, packages, attractions: [...new Set(packages.flatMap((p) => p.itinerary.flatMap((d) => d.attractions)))] };
    },
  );
}

/**
 * Each package's stays (16 Dec 2026): the picked hotels must exist on Admin → Hotels. A stay
 * with hotels gets its older `name` ("Hotel Polo Tower or similar") and `stars` (its first
 * hotel's) rewritten from them, and its own photos dropped (the hotels have theirs), for the
 * live site's older code, which reads only those (TODO.md). A stay without hotels is kept as typed.
 */
async function linkStays(experience: Experience): Promise<Experience> {
  const linked = await linkStops(
    experience.packages.map((p, i) => ({ path: `packages.${i}.hotels`, stops: p.hotels.map((h) => ({ ...h, names: h.name })) })),
    stayName,
  );
  if (!linked.ok) throw ApiError.validation(linked.fields, "A picked hotel no longer exists.");
  return {
    ...experience,
    packages: experience.packages.map((p, i) => ({
      ...p,
      hotels: linked.lists[i]!.map(({ names, ...h }) => {
        if (!h.hotels.length) return { ...h, name: names };
        const rest: PackageHotel = { ...h, name: names, images: [] };
        delete rest.image;
        delete rest.stars;
        const stars = linked.stars.get(h.hotels[0]!);
        return stars ? { ...rest, stars } : rest;
      }),
    })),
  };
}
