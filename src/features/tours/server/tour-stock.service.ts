import "server-only";
import { z } from "zod";
import { unifiedTourSchema, type UnifiedTour } from "@/content/tours/unified-schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { holdingAt } from "@/features/bookings/server/holds";
import { clock } from "@/features/cab-booking/rules";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { guestRows } from "@/features/experiences/pricing";
import type { Prisma } from "@/generated/prisma/client";
import { assertCanChange, hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { businessToday, isRealIsoDate, shiftIsoDate } from "@/ui/business-date";
import { MAX_STOCK, stockItemOf, stockNights, unitsFor, type PublicStock, type StockItem, type TourStockView } from "../inventory";

/**
 * Tour inventory on the server (see ../inventory.ts). An item is free by date:
 * its number that day − booked outside the website − held by online bookings (confirmed, or
 * waiting for payment inside their hold; holds.ts). Never cached.
 */

type Db = Prisma.TransactionClient;

/** The lock a booking takes for each date, so the last one can't be sold twice. */
export const stockLock = (tourId: string, itemId: string, date: string) => `tour-stock:${tourId}:${itemId}:${date}`;

/** Free on each date, inside a booking or payment transaction (after `stockLock`). `except`: that booking's own hold isn't counted. */
export async function freeOn(tx: Db, tourId: string, item: Pick<StockItem, "id" | "count">, dates: string[], now: Date, except?: string): Promise<Map<string, number>> {
  const where = { tourId, itemId: item.id, date: { in: dates } };
  const days = await tx.tourStockDay.findMany({ where, select: { date: true, count: true, offline: true } });
  const held = await tx.tourHold.groupBy({ by: ["date"], where: { ...where, ...(except ? { bookingId: { not: except } } : {}), booking: holdingAt(now) }, _sum: { qty: true } });
  return new Map(
    dates.map((date) => {
      const day = days.find((d) => d.date === date);
      return [date, (day?.count ?? item.count) - (day?.offline ?? 0) - (held.find((h) => h.date === date)?._sum.qty ?? 0)];
    }),
  );
}

/** A late payment's holds: is there still room for them? Items since removed no longer limit anything. */
export async function heldStillFree(tx: Db, bookingId: string, holds: { tourId: string; itemId: string; date: string; qty: number }[], now: Date): Promise<boolean> {
  const first = holds[0];
  if (!first) return true;
  const row = await tx.tour.findUnique({ where: { id: first.tourId }, select: { slug: true, content: true } });
  const item = (row && read(row)?.inventory?.find((i) => i.id === first.itemId)) || null;
  if (!item) return true;
  const free = await freeOn(tx, first.tourId, item, holds.map((h) => h.date), now, bookingId);
  return holds.every((h) => (free.get(h.date) ?? 0) >= h.qty);
}

function read(row: { slug: string; content: unknown }): UnifiedTour | null {
  const parsed = unifiedTourSchema.safeParse({ ...(row.content as object), slug: row.slug });
  return parsed.success ? parsed.data : null;
}

/**
 * What the booking form shows for a package: free per date for the next year, capped at what its
 * biggest group could need (at least 4), so the page never tells the whole stock of a big camp.
 * Null: no such package, or it uses no item.
 */
export async function packageStock(slug: string, packageId: string): Promise<PublicStock | null> {
  const db = getDb();
  const row = await db.tour.findUnique({ where: { slug, status: "published" }, select: { id: true, slug: true, content: true } });
  const tour = row && read(row);
  const pkg = tour?.packages.find((p) => p.id === packageId);
  const item = tour && pkg && stockItemOf(tour, pkg);
  if (!row || !item) return null;
  const nights = stockNights(item, tour.duration);
  const guests = guestRows(pkg, tour.kidsAge);
  const plenty = Math.max(4, unitsFor(item, guests.total ?? guests.rows.reduce((n, r) => n + r.max, 0)));
  const today = businessToday();
  // Bookings open a year ahead, and the last one may stay some nights more.
  const where = { tourId: row.id, itemId: item.id, date: { gte: today, lte: shiftIsoDate(today, { years: 1, days: nights }) } };
  const [days, held] = await Promise.all([
    db.tourStockDay.findMany({ where, select: { date: true, count: true, offline: true } }),
    db.tourHold.groupBy({ by: ["date"], where: { ...where, booking: holdingAt(new Date(clock())) }, _sum: { qty: true } }),
  ]);
  const cap = (n: number) => Math.min(Math.max(n, 0), plenty);
  const taken = new Map(held.map((h) => [h.date, h._sum.qty ?? 0]));
  const own = new Map(days.map((d) => [d.date, (d.count ?? item.count) - d.offline]));
  const free = Object.fromEntries([...new Set([...own.keys(), ...taken.keys()])].map((date) => [date, cap((own.get(date) ?? item.count) - (taken.get(date) ?? 0))]));
  return { name: item.name, sleeps: item.sleeps, nights, plenty, base: cap(item.count), days: free };
}

// ─── Admin → Tours → a tour → Inventory: the dates ──────────────────────────

const VIEW_DAYS = 14;
const MAX_RANGE_DAYS = 366;

async function findTour(id: string) {
  const row = isUuid(id) ? await getDb().tour.findUnique({ where: { id }, select: { id: true, slug: true, title: true, content: true, createdById: true } }) : null;
  if (!row) throw ApiError.notFound("No tour with this id.");
  return { row, items: read(row)?.inventory ?? [] };
}

/** Two weeks of every item of a tour, from `from` (default today). Needs tours:view; who booked needs cab_enquiries:view. */
export async function tourStockView(user: SessionUser, id: string, from?: string | null): Promise<TourStockView> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const { row, items } = await findTour(id);
  const today = businessToday();
  const start = from && isRealIsoDate(from) ? from : today;
  const dates = Array.from({ length: VIEW_DAYS }, (_, i) => shiftIsoDate(start, { days: i }));
  const db = getDb();
  const where = { tourId: row.id, date: { in: dates } };
  const [days, holds] = await Promise.all([
    db.tourStockDay.findMany({ where }),
    db.tourHold.findMany({
      where: { ...where, booking: { OR: [...holdingAt(new Date(clock())).OR, { status: "completed" as const }] } },
      select: { itemId: true, date: true, qty: true, booking: { select: { ref: true, name: true, status: true, details: true } } },
      orderBy: { booking: { createdAt: "asc" } },
    }),
  ]);
  return {
    from: start,
    today,
    dates,
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      count: item.count,
      days: dates.map((date) => {
        const day = days.find((d) => d.itemId === item.id && d.date === date);
        const mine = holds.filter((h) => h.itemId === item.id && h.date === date);
        const sum = (list: typeof mine) => list.reduce((n, h) => n + h.qty, 0);
        const total = day?.count ?? item.count;
        const booked = sum(mine);
        const offline = day?.offline ?? 0;
        return { date, own: day?.count ?? null, total, offline, booked, waiting: sum(mine.filter((h) => h.booking.status === "pending_payment")), free: total - offline - booked };
      }),
    })),
    bookings: hasPermission(user, "cab_enquiries:view")
      ? holds.map((h) => ({
          itemId: h.itemId,
          date: h.date,
          ref: h.booking.ref,
          name: h.booking.name,
          qty: h.qty,
          people: (h.booking.details as { experience?: { people?: number } } | null)?.experience?.people ?? 0,
          waiting: h.booking.status === "pending_payment",
        }))
      : null,
  };
}

const isoDate = z.string({ error: "Choose a date." }).refine(isRealIsoDate, "Choose a date.");
const amount = z.number({ error: "Enter a number." }).int("Whole numbers only.").min(0, "0 or more.").max(MAX_STOCK, `At most ${MAX_STOCK}.`);
const saveSchema = z
  .object({
    item: z.string().min(1).max(60),
    from: isoDate,
    to: isoDate,
    /** The number on these dates; null = back to the everyday one; left out = as it is. */
    count: amount.nullable().optional(),
    /** Booked outside the website (phone, WhatsApp); left out = as it is. */
    offline: amount.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.to < v.from) ctx.addIssue({ code: "custom", path: ["to"], message: "The last date can't be before the first." });
    if (v.count === undefined && v.offline === undefined) ctx.addIssue({ code: "custom", path: ["count"], message: "Fill in at least one box." });
  });

/** Saves an item's numbers for one date or a range (at most a year). Dates before today can't be changed. */
export async function saveTourStock(user: SessionUser, id: string, raw: unknown): Promise<void> {
  if (!hasPermission(user, "tours:edit_own")) throw ApiError.forbidden();
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = issueFields(parsed.error);
    throw ApiError.validation(fields, Object.values(fields)[0]);
  }
  const { from, to, count, offline } = parsed.data;
  const { row, items } = await findTour(id);
  assertCanChange(user, "tours", row.createdById);
  const item = items.find((i) => i.id === parsed.data.item);
  if (!item) throw ApiError.conflict("This item was removed or isn't saved yet. Save the tour, then try again.");
  if (from < businessToday()) throw ApiError.validation({ from: "Dates before today can't be changed." }, "Dates before today can't be changed.");
  const dates: string[] = [];
  for (let d = from; d <= to; d = shiftIsoDate(d, { days: 1 })) {
    dates.push(d);
    if (dates.length > MAX_RANGE_DAYS) throw ApiError.validation({ to: "At most a year at once." }, "At most a year at once.");
  }

  const where = { tourId: row.id, itemId: item.id, date: { gte: from, lte: to } };
  const before = await getDb().$transaction(async (tx) => {
    // Two people saving the same item at once wait for each other: neither loses the other's box.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`tour-stock-edit:${row.id}:${item.id}`}, 0))`;
    const saved = await tx.tourStockDay.findMany({ where, select: { date: true, count: true, offline: true } });
    const next = dates
      .map((date) => {
        const was = saved.find((s) => s.date === date);
        return { date, count: count === undefined ? (was?.count ?? null) : count, offline: offline ?? was?.offline ?? 0 };
      })
      // A date with nothing of its own needs no row.
      .filter((d) => d.count !== null || d.offline > 0);
    await tx.tourStockDay.deleteMany({ where });
    if (next.length) await tx.tourStockDay.createMany({ data: next.map((d) => ({ ...d, tourId: row.id, itemId: item.id, updatedById: user.id, updatedByName: user.name.slice(0, 80) })) });
    return saved;
  });

  const span = from === to ? from : `${from} to ${to}`;
  const was = (key: "count" | "offline", none: string) => {
    const all = new Set(dates.map((date) => String(before.find((b) => b.date === date)?.[key] ?? none)));
    return all.size === 1 ? [...all][0]! : "different numbers";
  };
  await recordAudit(user, {
    action: "tour.update",
    target: { type: "tour", id: row.id, label: row.title },
    changes: [
      ...(count === undefined ? [] : [{ field: `${item.name}, ${span}`, before: was("count", "everyday number"), after: count === null ? "everyday number" : String(count) }]),
      ...(offline === undefined ? [] : [{ field: `${item.name} booked outside the website, ${span}`, before: was("offline", "0"), after: String(offline) }]),
    ],
  });
}
