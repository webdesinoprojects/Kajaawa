import "server-only";
import { clock, toWhen } from "@/features/cab-booking/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { containsAny } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { PAGE_SIZE, type ListQuery, type Paged } from "@/server/utils/list-query";
import { itemName, type CabBookingDetails } from "../bookings.schema";
import { BOOKING_TABS, type AdminBooking, type AdminBookingRow, type BookingTab } from "../bookings-admin.types";

/**
 * The admin's Bookings section (BOOKING_AND_PAYMENT.md 7e). Read-only here (phase 1);
 * actions come in phase 3.
 *
 * Decided 9 Dec 2026: bookings use the "Cab enquiries & bookings" permission
 * (`cab_enquiries:view` to see, `cab_enquiries:edit` to act).
 */

const REF = /^KJ-\d{4}-[2-9A-Z]{4}$/;

/** A payment problem nobody has handled yet, an email that used all its tries, or a customer asking to cancel. */
const attention = (): Prisma.BookingWhereInput => ({
  OR: [{ payments: { some: { problemKind: { not: null }, handledAt: null } } }, { emails: { some: { status: "failed" } } }, { status: "confirmed", cancelRequestedAt: { not: null } }],
});

/** Each tab's filter. */
function tabWhere(tab: BookingTab | "all", now: Date): Prisma.BookingWhereInput {
  switch (tab) {
    case "upcoming":
      // Every confirmed trip, running ones too (client decision, 26 Dec 2026). The worker marks it
      // completed once its last day is over (completeFinishedTrips), which takes it out of here.
      return { status: "confirmed" };
    case "attention":
      return attention();
    case "waiting":
      return { status: "pending_payment", holdUntil: { gt: now } };
    case "completed":
      return { status: "completed" };
    case "expired":
      // Includes unpaid bookings whose hold ended a moment ago, before the sweep marked them.
      return { OR: [{ status: "expired" }, { status: "pending_payment", holdUntil: { lte: now } }] };
    case "cancelled":
      return { status: "cancelled" };
    case "all":
      return {};
  }
}

/** Soonest pickup first for the work tabs; newest first for the rest. */
function tabOrder(tab: BookingTab | "all"): Prisma.BookingOrderByWithRelationInput[] {
  if (tab === "upcoming") return [{ pickupDate: "asc" }, { pickupTime: "asc" }, { ref: "asc" }];
  if (tab === "waiting") return [{ holdUntil: "asc" }];
  return [{ createdAt: "desc" }, { id: "desc" }];
}

/** The search box: ref, name, phone, email or place. A phone may be typed with spaces or +91. */
function searchWhere(q: string): Prisma.BookingWhereInput {
  if (!q) return {};
  const digits = q.replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, "");
  return {
    OR: [
      ...(containsAny(q, ["ref", "name", "email", "fromPlace", "toPlace"]).OR ?? []),
      ...(/^\d{3,10}$/.test(digits) ? [{ phone: { contains: digits } }] : []),
    ],
  };
}

const rowSelect = {
  ref: true,
  status: true,
  details: true,
  fromPlace: true,
  toPlace: true,
  pickupDate: true,
  pickupTime: true,
  name: true,
  phone: true,
  total: true,
  payNow: true,
  createdAt: true,
  holdUntil: true,
  cancelRequestedAt: true,
  payments: { where: { problemKind: { not: null }, handledAt: null }, select: { id: true }, take: 1 },
  emails: { where: { status: "failed" as const }, select: { id: true }, take: 1 },
} satisfies Prisma.BookingSelect;

type RowData = Prisma.BookingGetPayload<{ select: typeof rowSelect }>;

function toRow(b: RowData): AdminBookingRow {
  const d = b.details as CabBookingDetails;
  return {
    ref: b.ref,
    // Unpaid past its hold is expired, even before the sweep marks it.
    status: b.status === "pending_payment" && b.holdUntil.getTime() <= clock() ? "expired" : b.status,
    label: d.label,
    title: bookingTitle(d, b.fromPlace, b.toPlace),
    from: b.fromPlace,
    to: b.toPlace,
    pickupDate: b.pickupDate,
    pickupTime: b.pickupTime,
    vehicle: itemName(d),
    name: b.name,
    phone: b.phone,
    total: b.total,
    payNow: b.payNow,
    needsAttention: b.payments.length > 0 || b.emails.length > 0 || (b.status === "confirmed" && b.cancelRequestedAt !== null),
    createdAt: b.createdAt.toISOString(),
  };
}

export async function listBookings(user: SessionUser, query: ListQuery<BookingTab>): Promise<Paged<AdminBookingRow>> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  const db = getDb();
  const now = new Date(clock());
  const where: Prisma.BookingWhereInput = { AND: [tabWhere(query.status, now), searchWhere(query.q)] };

  const tabs = [...BOOKING_TABS, "all"] as const;
  const [rows, total, ...counts] = await Promise.all([
    db.booking.findMany({ where, select: rowSelect, orderBy: tabOrder(query.status), skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.booking.count({ where }),
    // Tab counts ignore the search, like the other admin lists.
    ...tabs.map((t) => db.booking.count({ where: tabWhere(t, now) })),
  ]);

  return {
    items: rows.map(toRow),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: Object.fromEntries(tabs.map((t, i) => [t, counts[i]!])),
  };
}

/** How many bookings need the office (the sidebar's and the tab's red count). */
export async function countNeedingAttention(user: SessionUser): Promise<number> {
  if (!hasPermission(user, "cab_enquiries:view")) return 0;
  return getDb().booking.count({ where: attention() });
}

/** One booking with everything about it, or 404. By ref, or by id (History links use the id). */
export async function getBooking(user: SessionUser, rawRef: string): Promise<AdminBooking> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  const ref = rawRef.trim().toUpperCase();
  const byId = isUuid(rawRef.trim());
  if (!byId && !REF.test(ref)) throw ApiError.notFound("No booking with this reference.");

  const b = await getDb().booking.findUnique({
    where: byId ? { id: rawRef.trim() } : { ref },
    select: {
      ...rowSelect,
      id: true,
      kind: true,
      payMode: true,
      balance: true,
      email: true,
      pickupAddress: true,
      dropAddress: true,
      flight: true,
      notes: true,
      adminNote: true,
      statusNote: true,
      holdUntil: true,
      confirmedAt: true,
      cancelledAt: true,
      cancelRequestReason: true,
      cfOrderId: true,
      paidPaymentId: true,
      updatedAt: true,
      payments: { orderBy: { createdAt: "asc" } },
      emails: { orderBy: { createdAt: "asc" } },
      customer: { select: { email: true, name: true, phone: true, createdAt: true, lastLoginAt: true, _count: { select: { bookings: true } } } },
    },
  });
  if (!b) throw ApiError.notFound("No booking with this reference.");

  const unhandled = b.payments.some((p) => p.problemKind && !p.handledAt);
  const failedEmail = b.emails.some((e) => e.status === "failed");
  const d = b.details as CabBookingDetails;
  return {
    ...toRow({ ...b, payments: unhandled ? [{ id: "" }] : [], emails: failedEmail ? [{ id: "" }] : [] }),
    id: b.id,
    version: b.updatedAt.toISOString(),
    kind: b.kind,
    payMode: b.payMode,
    balance: b.balance,
    email: b.email,
    pickupAddress: b.pickupAddress,
    dropAddress: b.dropAddress,
    flight: b.flight,
    notes: b.notes,
    adminNote: b.adminNote,
    statusNote: b.statusNote,
    account: b.customer
      ? {
          email: b.customer.email,
          name: b.customer.name,
          phone: b.customer.phone,
          since: b.customer.createdAt.toISOString(),
          lastLoginAt: b.customer.lastLoginAt?.toISOString() ?? null,
          bookings: b.customer._count.bookings,
        }
      : null,
    details: {
      service: d.service,
      return: d.return,
      days: d.days,
      area: d.area,
      vehicle: d.vehicle ?? null,
      fare: d.fare,
      fareNote: d.fareNote,
      km: d.km,
      hours: d.hours,
      extraKm: d.extraKm,
      extraHour: d.extraHour,
      partPercent: d.partPercent,
      freeCancelHours: d.freeCancelHours,
      package: d.package ?? null,
      travellers: d.travellers ?? null,
      tour: d.tour ?? null,
      experience: d.experience ? { slug: d.experience.slug, title: d.experience.title, packageName: d.experience.packageName, people: d.experience.people, lines: d.experience.lines, cabs: d.experience.cabs ?? null, stock: d.experience.stock ?? null } : null,
    },
    holdUntil: b.holdUntil.toISOString(),
    confirmedAt: b.confirmedAt?.toISOString() ?? null,
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    cancelRequest: b.cancelRequestedAt ? { at: b.cancelRequestedAt.toISOString(), reason: b.cancelRequestReason } : null,
    cfOrderId: b.cfOrderId,
    updatedAt: b.updatedAt.toISOString(),
    payments: b.payments.map((p) => ({
      cfPaymentId: p.cfPaymentId,
      status: p.status,
      providerStatus: p.providerStatus,
      amount: Number(p.amount),
      currency: p.currency,
      method: p.method,
      bankReference: p.bankReference,
      message: p.message,
      paidAt: p.paidAt?.toISOString() ?? null,
      confirmedBooking: p.id === b.paidPaymentId,
      problemKind: p.problemKind,
      problem: p.problem,
      handled: p.handledAt ? { at: p.handledAt.toISOString(), by: p.handledByName, note: p.handledNote } : null,
      createdAt: p.createdAt.toISOString(),
    })),
    emails: b.emails.map((e) => ({
      type: e.type,
      status: e.status,
      recipient: e.recipient,
      attempts: e.attempts,
      lastError: e.lastError,
      sentAt: e.sentAt?.toISOString() ?? null,
      updatedAt: e.updatedAt.toISOString(),
    })),
  };
}

export type BookingPickup = { ref: string; time: string; title: string; vehicle: string; name: string };
export type BookingsSummary = {
  today: { date: string; count: number; next: BookingPickup[] };
  tomorrow: { date: string; count: number; next: BookingPickup[] };
  waiting: number;
  attention: number;
};

/** The Dashboard's bookings tiles: today's and tomorrow's pickups (India time), waiting, needs attention. */
export async function bookingsSummary(user: SessionUser): Promise<BookingsSummary | null> {
  if (!hasPermission(user, "cab_enquiries:view")) return null;
  const db = getDb();
  const now = new Date(clock());
  const today = toWhen(now).date;
  const tomorrow = toWhen(new Date(now.getTime() + 24 * 3_600_000)).date;
  const LIST = 5;

  const pickups = async (date: string) => {
    const where = { pickupDate: date, status: { in: ["confirmed" as const, "completed" as const] } };
    const [count, rows] = await Promise.all([
      db.booking.count({ where }),
      db.booking.findMany({ where, select: { ref: true, pickupTime: true, fromPlace: true, toPlace: true, details: true, name: true }, orderBy: [{ pickupTime: "asc" }, { ref: "asc" }], take: LIST }),
    ]);
    return {
      date,
      count,
      next: rows.map((r) => {
        const d = r.details as CabBookingDetails;
        return { ref: r.ref, time: r.pickupTime, title: bookingTitle(d, r.fromPlace, r.toPlace), vehicle: itemName(d), name: r.name };
      }),
    };
  };

  const [t, tm, waiting, attentionCount] = await Promise.all([
    pickups(today),
    pickups(tomorrow),
    db.booking.count({ where: tabWhere("waiting", now) }),
    db.booking.count({ where: attention() }),
  ]);
  return { today: t, tomorrow: tm, waiting, attention: attentionCount };
}

/** The route ("Shillong → Guwahati"), the package or the experience. */
function bookingTitle(d: CabBookingDetails, from: string, to: string): string {
  return d.tour?.title ?? d.experience?.title ?? d.package?.title ?? `${from} → ${to}`;
}
