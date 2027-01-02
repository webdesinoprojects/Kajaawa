import "server-only";
import { z } from "zod";
import { unifiedTourSchema, type UnifiedTour } from "@/content/tours/unified-schema";
import { checkTourDraft } from "../tours-admin.schema";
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
import { MAX_PLACES, placesProblem, type FillReply, type Places, type PublicPlaces, type TourPlacesView } from "../inventory";

/**
 * Tour inventory on the server (see ../inventory.ts). Free on a date: its places − booked outside
 * the website − taken by online bookings (confirmed, or waiting for payment inside their hold;
 * holds.ts). Never cached.
 */

type Db = Prisma.TransactionClient;
type Use = Places & { tourId: string; packageId: string; date: string };

/** The lock a booking takes for its package and date, so the last place can't be sold twice. */
export const placesLock = (use: Pick<Use, "tourId" | "packageId" | "date">) => `tour-places:${use.tourId}:${use.packageId}:${use.date}`;

/**
 * Why a booking doesn't fit, or null, inside a booking or payment transaction (after `placesLock`).
 * `except`: that booking's own places aren't counted.
 */
export async function placesShort(tx: Db, use: Use, now: Date, except?: string): Promise<string | null> {
  const where = { tourId: use.tourId, packageId: use.packageId };
  const day = await tx.tourPackageDay.findFirst({ where: { ...where, date: use.date } });
  if (!day) return placesProblem(null, use);
  const taken = await tx.tourPlaces.aggregate({ where: { ...where, date: use.date, ...(except ? { bookingId: { not: except } } : {}), booking: holdingAt(now) }, _sum: { adults: true, children: true } });
  return placesProblem({ adults: day.adults - day.offlineAdults - (taken._sum.adults ?? 0), children: day.children - day.offlineChildren - (taken._sum.children ?? 0) }, use);
}

function read(row: { slug: string; content: unknown }): UnifiedTour | null {
  const parsed = unifiedTourSchema.safeParse({ ...(row.content as object), slug: row.slug });
  return parsed.success ? parsed.data : null;
}

/**
 * What the booking form shows for a package: free places on each filled date of the next year, capped at
 * what its biggest group could need (at least 4), so the page never tells all the numbers. Null: no such
 * tour or package.
 */
export async function packagePlaces(slug: string, packageId: string): Promise<PublicPlaces | null> {
  const db = getDb();
  const row = await db.tour.findUnique({ where: { slug, status: "published" }, select: { id: true, slug: true, content: true } });
  const tour = row && read(row);
  const pkg = tour?.packages.find((p) => p.id === packageId);
  if (!row || !tour || !pkg) return null;
  const mine = { tourId: row.id, packageId };
  const today = businessToday();
  const where = { ...mine, date: { gte: today, lte: shiftIsoDate(today, { years: 1 }) } };
  const [days, taken] = await Promise.all([
    db.tourPackageDay.findMany({ where }),
    db.tourPlaces.groupBy({ by: ["date"], where: { ...where, booking: holdingAt(new Date(clock())) }, _sum: { adults: true, children: true } }),
  ]);
  const most = (key: "adults" | "children") => Math.max(4, guestRows(pkg, tour.kidsAge).rows.find((r) => r.key === key)?.max ?? 0);
  const [mostAdults, mostChildren] = [most("adults"), most("children")];
  const cap = (n: number, top: number) => Math.min(Math.max(n, 0), top);
  const by = new Map(taken.map((t) => [t.date, t._sum]));
  return {
    days: Object.fromEntries(
      days.map((d) => [
        d.date,
        { adults: cap(d.adults - d.offlineAdults - (by.get(d.date)?.adults ?? 0), mostAdults), children: cap(d.children - d.offlineChildren - (by.get(d.date)?.children ?? 0), mostChildren) },
      ]),
    ),
  };
}

// ─── Admin → Tours → a tour → Inventory ─────────────────────────────────────

const VIEW_DAYS = 14;
const MAX_RANGE_DAYS = 366;

async function findTour(id: string) {
  const row = isUuid(id) ? await getDb().tour.findUnique({ where: { id }, select: { id: true, slug: true, title: true, content: true, createdById: true } }) : null;
  if (!row) throw ApiError.notFound("No tour with this id.");
  // A draft may still have empty boxes; its dates can be filled already.
  const checked = checkTourDraft({ ...(row.content as object), slug: row.slug });
  return { row, packages: (checked.ok ? checked.tour.packages : []).map((p, i) => ({ id: p.id, name: p.name || `Package ${i + 1}` })) };
}

/** Two weeks of every package of a tour, from `from` (default today). Needs tours:view; who booked needs cab_enquiries:view. */
export async function tourPlacesView(user: SessionUser, id: string, from?: string | null): Promise<TourPlacesView> {
  if (!hasPermission(user, "tours:view")) throw ApiError.forbidden();
  const { row, packages } = await findTour(id);
  const today = businessToday();
  const start = from && isRealIsoDate(from) ? from : today;
  const dates = Array.from({ length: VIEW_DAYS }, (_, i) => shiftIsoDate(start, { days: i }));
  const db = getDb();
  const where = { tourId: row.id, date: { in: dates } };
  const [days, taken, last] = await Promise.all([
    db.tourPackageDay.findMany({ where }),
    db.tourPlaces.findMany({
      where: { ...where, booking: { OR: [...holdingAt(new Date(clock())).OR, { status: "completed" as const }] } },
      select: { packageId: true, date: true, adults: true, children: true, booking: { select: { ref: true, name: true, status: true } } },
      orderBy: { booking: { createdAt: "asc" } },
    }),
    db.tourPackageDay.groupBy({ by: ["packageId"], where: { tourId: row.id }, _max: { date: true } }),
  ]);
  return {
    from: start,
    today,
    dates,
    packages: packages.map((p) => ({
      ...p,
      until: last.find((l) => l.packageId === p.id)?._max.date ?? null,
      days: dates.map((date) => {
        const d = days.find((x) => x.packageId === p.id && x.date === date);
        const mine = taken.filter((t) => t.packageId === p.id && t.date === date);
        return {
          date,
          total: d ? { adults: d.adults, children: d.children } : null,
          offline: { adults: d?.offlineAdults ?? 0, children: d?.offlineChildren ?? 0 },
          booked: { adults: mine.reduce((n, t) => n + t.adults, 0), children: mine.reduce((n, t) => n + t.children, 0) },
          waiting: mine.filter((t) => t.booking.status === "pending_payment").length,
        };
      }),
    })),
    bookings: hasPermission(user, "cab_enquiries:view")
      ? taken.map((t) => ({ packageId: t.packageId, date: t.date, ref: t.booking.ref, name: t.booking.name, adults: t.adults, children: t.children, waiting: t.booking.status === "pending_payment" }))
      : null,
  };
}

const isoDate = z.string({ error: "Choose a date." }).refine(isRealIsoDate, "Choose a date.");
const amount = z.number({ error: "Enter a number." }).int("Whole numbers only.").min(0, "0 or more.").max(MAX_PLACES, `At most ${MAX_PLACES}.`);
const places = z.object({ adults: amount, children: amount });
const packageId = z.string().min(1).max(120);

const saveSchema = z.discriminatedUnion("do", [
  /** Fills packages in for a range of dates (at most a year). */
  z.object({
    do: z.literal("fill"),
    from: isoDate,
    to: isoDate,
    packages: z.record(packageId, places).refine((p) => Object.keys(p).length > 0, "Fill in at least one package."),
    /** What to do with dates that already have other numbers; unset = ask when only some of them do. */
    existing: z.enum(["replace", "keep"]).optional(),
  }),
  /** One package on one date, with what was booked outside the website. */
  z.object({ do: z.literal("day"), package: packageId, date: isoDate, adults: amount, children: amount, offlineAdults: amount, offlineChildren: amount }),
  /** Empties a package: all its dates go, and it takes queries only. */
  z.object({ do: z.literal("clear"), package: packageId }),
]);

const words = (p: Places) => `${p.adults} ${p.adults === 1 ? "adult" : "adults"}, ${p.children} ${p.children === 1 ? "child" : "children"}`;
const sameAs = (a: Places, b: Places) => a.adults === b.adults && a.children === b.children;

/** "12 Jan 2027 – 15 Jan 2027: 10 adults, 5 children", one line for each run of days with the same numbers. */
function runs(days: (Places & { date: string })[]): string[] {
  const text = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const out: { from: string; to: string; p: Places }[] = [];
  for (const d of days) {
    const last = out.at(-1);
    if (last && sameAs(last.p, d) && shiftIsoDate(last.to, { days: 1 }) === d.date) last.to = d.date;
    else out.push({ from: d.date, to: d.date, p: d });
  }
  return out.map((r) => `${r.from === r.to ? text(r.from) : `${text(r.from)} – ${text(r.to)}`}: ${words(r.p)}`);
}

/** Saves a tour's places (fill a range, one day, or empty a package). Dates before today can't be changed. */
export async function saveTourPlaces(user: SessionUser, id: string, raw: unknown): Promise<FillReply> {
  if (!hasPermission(user, "tours:edit_own")) throw ApiError.forbidden();
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = issueFields(parsed.error);
    throw ApiError.validation(fields, Object.values(fields)[0]);
  }
  const input = parsed.data;
  const { row, packages } = await findTour(id);
  assertCanChange(user, "tours", row.createdById);
  const wanted = input.do === "fill" ? Object.keys(input.packages) : [input.package];
  if (wanted.some((w) => !packages.some((p) => p.id === w))) throw ApiError.conflict("A package was removed or isn't saved yet. Save the tour, then try again.");
  const chosen = packages.filter((p) => wanted.includes(p.id));

  const today = businessToday();
  const past = () => ApiError.validation({ from: "Dates before today can't be changed." }, "Dates before today can't be changed.");
  const dates: string[] = [];
  if (input.do === "fill") {
    if (input.from < today) throw past();
    if (input.to < input.from) throw ApiError.validation({ to: "The last date can't be before the first." }, "The last date can't be before the first.");
    for (let d = input.from; d <= input.to; d = shiftIsoDate(d, { days: 1 })) {
      dates.push(d);
      if (dates.length > MAX_RANGE_DAYS) throw ApiError.validation({ to: "At most a year at once." }, "At most a year at once.");
    }
  } else if (input.do === "day" && input.date < today) throw past();

  const stamp = { updatedById: user.id, updatedByName: user.name.slice(0, 80) };
  type Change = { field: string; before: string | null; after: string | null };
  const result = await getDb().$transaction(async (tx): Promise<FillReply & { changes: Change[] }> => {
    // Two people saving the same tour's places at once wait for each other: neither loses the other's numbers.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`tour-places-edit:${row.id}`}, 0))`;
    const first = chosen[0]!;

    if (input.do === "clear") {
      const { count } = await tx.tourPackageDay.deleteMany({ where: { tourId: row.id, packageId: first.id } });
      return { saved: count, ask: [], changes: count ? [{ field: `${first.name} places`, before: `${count} dates filled in`, after: "none: queries only" }] : [] };
    }

    if (input.do === "day") {
      const key = { tourId: row.id, packageId: first.id, date: input.date };
      const was = await tx.tourPackageDay.findUnique({ where: { tourId_packageId_date: key } });
      const next = { adults: input.adults, children: input.children, offlineAdults: input.offlineAdults, offlineChildren: input.offlineChildren };
      await tx.tourPackageDay.upsert({ where: { tourId_packageId_date: key }, create: { ...key, ...next, ...stamp }, update: { ...next, ...stamp } });
      const outside = { adults: next.offlineAdults, children: next.offlineChildren };
      const wasOutside = { adults: was?.offlineAdults ?? 0, children: was?.offlineChildren ?? 0 };
      return {
        saved: 1,
        ask: [],
        changes: [
          ...(was && sameAs(was, next) ? [] : [{ field: `${first.name} places, ${input.date}`, before: was ? words(was) : "not filled in", after: words(next) }]),
          ...(sameAs(wasOutside, outside) ? [] : [{ field: `${first.name} booked outside the website, ${input.date}`, before: words(wasOutside), after: words(outside) }]),
        ],
      };
    }

    const saved = await tx.tourPackageDay.findMany({ where: { tourId: row.id, packageId: { in: wanted }, date: { gte: input.from, lte: input.to } }, orderBy: { date: "asc" } });
    const plan = chosen.map((pkg) => {
      const next = input.packages[pkg.id]!;
      const mine = saved.filter((s) => s.packageId === pkg.id);
      const other = mine.filter((s) => !sameAs(s, next));
      // The same other numbers on every date are a plain change ("20 → 30"), not a surprise.
      const surprise = other.length > 0 && !(mine.length === dates.length && mine.every((m) => sameAs(m, mine[0]!)));
      return { pkg, next, mine, other, surprise };
    });
    if (!input.existing) {
      const ask = plan
        .filter((p) => p.surprise)
        .map((p) => {
          const list = runs(p.other);
          return `${p.pkg.name}: ${list.slice(0, 4).join("; ")}${list.length > 4 ? ` and ${list.length - 4} more` : ""}`;
        });
      if (ask.length) return { saved: 0, ask, changes: [] };
    }
    const writes = plan
      .map((p) => {
        const kept = new Set((input.existing === "keep" ? p.mine : p.mine.filter((m) => sameAs(m, p.next))).map((m) => m.date));
        return { ...p, dates: dates.filter((d) => !kept.has(d)) };
      })
      .filter((p) => p.dates.length);
    for (const p of writes) await tx.tourPackageDay.deleteMany({ where: { tourId: row.id, packageId: p.pkg.id, date: { in: p.dates } } });
    if (writes.length)
      await tx.tourPackageDay.createMany({
        data: writes.flatMap((p) =>
          p.dates.map((date) => {
            // What was booked by phone or WhatsApp on a date stays.
            const was = p.mine.find((m) => m.date === date);
            return { tourId: row.id, packageId: p.pkg.id, date, ...p.next, offlineAdults: was?.offlineAdults ?? 0, offlineChildren: was?.offlineChildren ?? 0, ...stamp };
          }),
        ),
      });
    const span = input.from === input.to ? input.from : `${input.from} to ${input.to}`;
    return {
      saved: writes.reduce((n, p) => n + p.dates.length, 0),
      ask: [],
      changes: writes.map((p) => {
        const was = new Set(p.dates.map((d) => p.mine.find((m) => m.date === d)).map((m) => (m ? words(m) : "not filled in")));
        return { field: `${p.pkg.name} places, ${span}${input.existing === "keep" && p.other.length ? " (dates already filled kept)" : ""}`, before: was.size > 1 ? "different numbers" : [...was][0]!, after: words(p.next) };
      }),
    };
  }, { timeout: 20_000 });

  if (result.changes.length) await recordAudit(user, { action: "tour.update", target: { type: "tour", id: row.id, label: row.title }, changes: result.changes });
  return { saved: result.saved, ask: result.ask };
}
