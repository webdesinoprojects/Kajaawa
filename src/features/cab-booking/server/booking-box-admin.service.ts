import "server-only";
import { pagePrefillSchema } from "@/content/cab-booking/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { bookingBoxSchema, issueFields, saveBookingBoxSchema } from "../cab-fares-admin.schema";
import { itemChanges, parseVersion, refreshFares, requireId, savedByOthers } from "./cab-fares-admin.shared";

/**
 * How one cab page opens the booking box. It is part of the cab page, so it uses the
 * cab page permissions (not cab_fares).
 */

const select = { createdById: true, id: true, title: true, bookingPrefill: true, updatedAt: true } as const;

async function find(id: string) {
  const row = await getDb().cabPage.findUnique({ where: { id: requireId(id, "cab page") }, select });
  if (!row) throw ApiError.notFound("No cab page with this id.");
  return row;
}

/** The route this page belongs to, if any: the box then opens on it, whatever is set here. */
export async function routeOfCabPage(user: SessionUser, slug: string): Promise<string | null> {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  const route = await getDb().cabRoute.findFirst({ where: { pageSlug: slug }, select: { fromCity: true, toCity: true } });
  return route ? `${route.fromCity} → ${route.toCity}` : null;
}

const toBox = (row: Awaited<ReturnType<typeof find>>) => {
  const parsed = pagePrefillSchema.safeParse(row.bookingPrefill);
  return { bookingBox: parsed.success ? parsed.data : null, version: row.updatedAt.toISOString() };
};

export async function getBookingBox(user: SessionUser, id: string) {
  if (!hasPermission(user, "cab_pages:view")) throw ApiError.forbidden();
  return toBox(await find(id));
}

export async function saveBookingBox(user: SessionUser, id: string, raw: unknown) {
  if (!hasPermission(user, "cab_pages:edit_own")) throw ApiError.forbidden();
  const body = saveBookingBoxSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const checked = bookingBoxSchema.safeParse(body.data.bookingBox);
  if (!checked.success) throw ApiError.validation(issueFields(checked.error));
  const before = await find(id);
  assertCanChange(user, "cab_pages", before.createdById);

  let row;
  try {
    row = await getDb().cabPage.update({
      where: { id: before.id, updatedAt: parseVersion(body.data.version) },
      // `updatedAt` is kept, so saving the box doesn't make an open page editor out of date
      // (the history says who changed it).
      data: { bookingPrefill: checked.data ?? Prisma.DbNull, updatedAt: before.updatedAt },
      select,
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers("cab page");
    throw error;
  }
  const changes = itemChanges(toBox(before).bookingBox, checked.data).map((c) => ({ ...c, field: `booking box ${c.field}` }));
  if (changes.length) await recordAudit(user, { action: "cab_page.update", target: { type: "cab_page", id, label: row.title }, changes });
  refreshFares();
  return toBox(row);
}
