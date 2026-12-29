import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { redirectSchema, type Redirect } from "@/content/redirects/schema";
import { servedPaths } from "@/content/served-paths";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { AuditChange } from "@/features/audit/audit.types";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { createRedirectSchema, REDIRECT_KIND_LIST, saveRedirectSchema, type RedirectKind } from "../redirects-admin.schema";
import type { AdminRedirect } from "../redirects-admin.types";

/**
 * Redirects: old addresses that send visitors to new ones. Stored in PostgreSQL
 * (`redirects`, one row per old address) and checked by zod (`redirectSchema`) on every
 * read. The proxy gets them through /api/content/live-slugs/ (it can't use the database).
 *
 * Reads are cached ("use cache") and tagged `redirects`; every admin change expires
 * the tag, so the proxy picks it up on its next refresh (within ~15 seconds). The
 * cache also refreshes itself every hour, which picks up changes made outside the
 * admin (the import script).
 */

/** Cache tag on every read of the redirects. */
export const REDIRECTS_TAG = "redirects";

/** Every redirect that passes the check, by old address (A–Z). Rows that fail are left out and logged. */
export async function listRedirects(): Promise<Redirect[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(REDIRECTS_TAG);
  const rows = await getDb().redirect.findMany({ select: { fromPath: true, toPath: true, statusCode: true }, orderBy: { fromPath: "asc" } });
  return rows.flatMap((r) => {
    const parsed = redirectSchema.safeParse({ from: r.fromPath, to: r.toPath, status: r.statusCode });
    if (parsed.success) return [parsed.data];
    console.error(`[redirects] "${r.fromPath}" fails the redirect check and is ignored:`, parsed.error.issues[0]?.message);
    return [];
  });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: redirects:view to read,
// redirects:edit to change. Errors are ApiError (403, 404, 409, 422 with field errors).

type StoredRedirect = {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  createdById: string | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** One page of redirects for the admin list, A–Z by old address, with a count per kind (301 / 302). Search: either address. */
export async function listRedirectsAdmin(user: SessionUser, query: ListQuery<RedirectKind>): Promise<Paged<AdminRedirect>> {
  if (!hasPermission(user, "redirects:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { statusCode: Number(query.status) } : {}),
    ...containsAny(query.q, ["fromPath", "toPath"]),
  };
  const countByCode = () => db.redirect.groupBy({ by: ["statusCode"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: REDIRECT_KIND_LIST,
    page: ({ skip, take }) =>
      Promise.all([db.redirect.findMany({ where, orderBy: [{ fromPath: "asc" }, { id: "asc" }], skip, take }), db.redirect.count({ where })]),
    countByStatus: async () => (await countByCode()).map((g) => ({ status: String(g.statusCode), _count: g._count })),
    toItem: toAdmin,
  });
}

/** One redirect for the edit screen, or 404. */
export async function getRedirectAdmin(user: SessionUser, id: string): Promise<AdminRedirect> {
  if (!hasPermission(user, "redirects:view")) throw ApiError.forbidden();
  return toAdmin(await findById(id));
}

/** Adds a redirect. It works within about 15 seconds (the proxy's refresh). */
export async function createRedirect(user: SessionUser, raw: unknown): Promise<AdminRedirect> {
  if (!hasPermission(user, "redirects:edit_own")) throw ApiError.forbidden();
  const body = createRedirectSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const redirect = await checkForSave(body.data.redirect, null);

  let row;
  try {
    row = await getDb().redirect.create({
      data: { fromPath: redirect.from, toPath: redirect.to, statusCode: redirect.status, createdById: user.id, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ from: "This old address already has a redirect." });
    throw error;
  }

  await recordAudit(user, {
    action: "redirect.create",
    target: { type: "redirect", id: row.id, label: row.fromPath },
    changes: [
      { field: "to", before: null, after: row.toPath },
      { field: "status", before: null, after: String(row.statusCode) },
    ],
  });
  refresh();
  return toAdmin(row);
}

/** Changes a redirect (its old address too). `version` must match, or 409. */
export async function saveRedirect(user: SessionUser, id: string, raw: unknown): Promise<AdminRedirect> {
  if (!hasPermission(user, "redirects:edit_own")) throw ApiError.forbidden();
  const body = saveRedirectSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  assertCanChange(user, "redirects", before.createdById);
  const redirect = await checkForSave(body.data.redirect, before.id);
  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  let row;
  try {
    row = await getDb().redirect.update({
      where: { id: before.id, updatedAt: version },
      data: { fromPath: redirect.from, toPath: redirect.to, statusCode: redirect.status, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) {
      throw ApiError.conflict("Someone else saved this redirect after you opened it. Reload the page to see their changes, then make yours again.");
    }
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ from: "This old address already has a redirect." });
    throw error;
  }

  const changes: AuditChange[] = [];
  if (before.fromPath !== row.fromPath) changes.push({ field: "from", before: before.fromPath, after: row.fromPath });
  if (before.toPath !== row.toPath) changes.push({ field: "to", before: before.toPath, after: row.toPath });
  if (before.statusCode !== row.statusCode) changes.push({ field: "status", before: String(before.statusCode), after: String(row.statusCode) });
  if (changes.length) await recordAudit(user, { action: "redirect.update", target: { type: "redirect", id, label: row.fromPath }, changes });
  refresh();
  return toAdmin(row);
}

/** Removes a redirect: the old address then answers like any other (404 unless a page exists). */
export async function deleteRedirect(user: SessionUser, id: string): Promise<void> {
  if (!hasPermission(user, "redirects:edit_own")) throw ApiError.forbidden();
  const before = await findById(id);
  assertCanChange(user, "redirects", before.createdById);
  try {
    await getDb().redirect.delete({ where: { id: before.id } });
  } catch (error) {
    // Already removed by someone else: the result is the same.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) return;
    throw error;
  }
  await recordAudit(user, {
    action: "redirect.delete",
    target: { type: "redirect", id, label: before.fromPath },
    changes: [
      { field: "to", before: before.toPath, after: null },
      { field: "status", before: String(before.statusCode), after: null },
    ],
  });
  refresh();
}

function refresh(): void {
  revalidateTag(REDIRECTS_TAG, { expire: 0 });
}

/**
 * The checks every save runs (`selfId`: the redirect being changed, null when adding):
 * - the redirect's own data (zod: address shapes, status, not to itself);
 * - the old address isn't a published page (the redirect would hide it);
 * - no chains: the new address isn't itself redirected, and no other redirect leads
 *   to the old address (a visitor would be sent on twice, or round in a loop).
 */
async function checkForSave(raw: unknown, selfId: string | null): Promise<Redirect> {
  const parsed = redirectSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  const redirect = parsed.data;

  if (await isPage(redirect.from)) {
    throw ApiError.validation({ from: `${redirect.from} is a page on this site. A redirect would hide it; unpublish the page first.` });
  }

  const db = getDb();
  const others = { id: selfId ? { not: selfId } : undefined };
  const target = redirect.to.startsWith("/") ? (redirect.to.endsWith("/") ? redirect.to : `${redirect.to}/`) : null;
  const [onward, leadingHere] = await Promise.all([
    target ? db.redirect.findFirst({ where: { ...others, fromPath: target }, select: { toPath: true } }) : null,
    db.redirect.findFirst({ where: { ...others, toPath: { in: [redirect.from, redirect.from.slice(0, -1)] } }, select: { fromPath: true } }),
  ]);
  const errors: Record<string, string> = {};
  if (onward) errors.to = `${target} is itself redirected to ${onward.toPath}. Point this redirect straight there.`;
  if (leadingHere) errors.from = `${leadingHere.fromPath} redirects to this address. Point that redirect to the new address first.`;
  if (Object.keys(errors).length) throw ApiError.validation(errors);
  return redirect;
}

/**
 * True when `path` is a page visitors can open: a fixed page, or a published content record.
 * A draft doesn't count, so a duplicate page can be unpublished and its address redirected;
 * it can't be published again while redirected (assertNotRedirected).
 */
async function isPage(path: string): Promise<boolean> {
  if (servedPaths.has(path)) return true;
  const m = /^\/(cars|tours|experiences|destinations|blog)\/([^/]+)\/$/.exec(path);
  if (!m) return false;
  const slug = m[2]!.toLowerCase();
  const db = getDb();
  const where = { where: { slug, status: "published" as const }, select: { id: true } };
  switch (m[1]) {
    case "cars":
      return !!(await db.cabPage.findUnique(where));
    case "tours":
      return !!(await db.tour.findUnique(where));
    case "experiences":
      return !!(await db.experience.findUnique(where));
    case "blog":
      return !!(await db.blogPost.findUnique(where));
    default:
      return !!(await db.destination.findUnique(where));
  }
}

async function findById(id: string): Promise<StoredRedirect> {
  if (!isUuid(id)) throw ApiError.notFound("No redirect with this id.");
  const row = await getDb().redirect.findUnique({ where: { id } });
  if (!row) throw ApiError.notFound("No redirect with this id.");
  return row;
}

function toAdmin(r: StoredRedirect): AdminRedirect {
  return {
    id: r.id,
    from: r.fromPath,
    to: r.toPath,
    status: r.statusCode === 302 ? 302 : 301,
    version: r.updatedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedByName,
    createdById: r.createdById,
  };
}
