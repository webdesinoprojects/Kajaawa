import "server-only";
import { travellersLabel } from "@/features/bookings/travellers";
import { cabsText, type CabBookingDetails } from "@/features/bookings/bookings.schema";
import { getContact } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { businessToday } from "@/ui/business-date";
import type { AccountBookingCard, AccountBookingDetail, AccountBookingTab } from "../account-bookings.types";

/**
 * The customer's own bookings (CUSTOMER_ACCOUNTS.md, Phase 5).
 *
 * Decided 10 Dec 2026 (option A): bookings made as a guest before accounts existed show
 * too, matched by email: the login code proves the customer owns that inbox, which already
 * has those bookings' confirmation emails. `linkGuestBookings` joins them to the account
 * for good (on each login, and before each list, so customers logged in before this
 * change get them too).
 */

/** Joins the email's guest bookings to the account. Never fails; returns how many were joined. */
export async function linkGuestBookings(customer: { id: string; email: string }): Promise<number> {
  try {
    const { count } = await getDb().booking.updateMany({ where: { customerId: null, email: customer.email }, data: { customerId: customer.id } });
    return count;
  } catch (error) {
    console.error("[account] Could not link guest bookings:", error);
    return 0;
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function peopleOf(d: CabBookingDetails): string | null {
  if (d.travellers) return travellersLabel(d.travellers);
  const people = d.tour?.people ?? d.experience?.people;
  return people ? plural(people, "person", "people") : null;
}

const CARD_FIELDS = {
  ref: true, kind: true, status: true, details: true, pickupDate: true, pickupTime: true, fromPlace: true, toPlace: true,
  total: true, payNow: true, balance: true, holdUntil: true, confirmedAt: true, cancelRequestedAt: true,
} as const;

type CardRow = {
  ref: string; kind: AccountBookingCard["kind"]; status: "pending_payment" | "confirmed" | "completed" | "expired" | "cancelled"; details: unknown;
  pickupDate: string; pickupTime: string; fromPlace: string; toPlace: string; total: number; payNow: number; balance: number; holdUntil: Date; confirmedAt: Date | null; cancelRequestedAt: Date | null;
};

function toCard(b: CardRow, now: Date): AccountBookingCard {
  const d = b.details as CabBookingDetails;
  const lastDay = d.days?.length ? d.days[d.days.length - 1]! : (d.return?.date ?? b.pickupDate);
  const held = b.status === "pending_payment" && b.holdUntil > now;
  // An expired one (only ever opened, never listed) counts as cancelled for the tab.
  const status = held ? "waiting" : b.status === "pending_payment" || b.status === "expired" ? "cancelled" : b.status;
  const tab: AccountBookingTab = status === "cancelled" ? "cancelled" : status === "completed" || lastDay < businessToday(now) ? "past" : "upcoming";
  const paid = b.confirmedAt ? b.payNow : 0;
  return {
    ref: b.ref,
    kind: b.kind,
    tab,
    status,
    title: d.tour?.title ?? d.experience?.title ?? d.package?.title ?? `${b.fromPlace} → ${b.toPlace}`,
    item: d.vehicle?.name ?? d.experience?.packageName ?? d.tour?.tier ?? "",
    label: d.tour ? "Tour" : d.experience ? "Experience" : d.package ? "Taxi package" : d.label,
    date: b.pickupDate,
    time: b.pickupTime,
    endDate: lastDay !== b.pickupDate ? lastDay : null,
    people: peopleOf(d),
    total: b.total,
    payNow: b.payNow,
    paid,
    balance: b.balance,
    holdUntil: held ? b.holdUntil.toISOString() : null,
    cancelRequestedAt: status === "confirmed" && tab === "upcoming" ? (b.cancelRequestedAt?.toISOString() ?? null) : null,
  };
}

/**
 * Every booking of the customer, newest trip first within each tab. Hidden: unpaid bookings
 * whose hold ran out (expired). Waiting ones still held show, so the customer can pay.
 */
export async function listCustomerBookings(customer: { id: string; email: string }, now = new Date()): Promise<AccountBookingCard[]> {
  await linkGuestBookings(customer);
  const rows = await getDb().booking.findMany({
    where: {
      customerId: customer.id,
      OR: [{ status: { in: ["confirmed", "completed", "cancelled"] } }, { status: "pending_payment", holdUntil: { gt: now } }],
    },
    orderBy: [{ pickupDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: CARD_FIELDS,
  });
  const cards = rows.map((b) => toCard(b, now));

  // Upcoming: the soonest first. Past and cancelled: the most recent first (as fetched).
  const upcoming = cards.filter((c) => c.tab === "upcoming").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return [...upcoming, ...cards.filter((c) => c.tab !== "upcoming")];
}

const REF = /^KJ-\d{4}-[2-9A-Z]{4}$/;
const inr = (n: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n)}`;

/**
 * One of the customer's own bookings in full (Phase 6). Someone else's, or an unknown ref,
 * is "not found" either way, so a ref can't be tested for existence.
 */
export async function getCustomerBooking(customer: { id: string; email: string }, rawRef: string, now = new Date()): Promise<AccountBookingDetail> {
  const ref = rawRef.trim().toUpperCase();
  const notFound = () => ApiError.notFound("No booking with this reference in your account.");
  if (!REF.test(ref)) throw notFound();
  await linkGuestBookings(customer);
  const b = await getDb().booking.findFirst({
    where: { ref, customerId: customer.id },
    select: {
      ...CARD_FIELDS, payMode: true, name: true, phone: true, email: true, pickupAddress: true, dropAddress: true, flight: true, notes: true,
      payments: { where: { status: "success" }, orderBy: { paidAt: "asc" }, select: { cfPaymentId: true, amount: true, method: true, paidAt: true } },
    },
  });
  if (!b) throw notFound();
  const d = b.details as CabBookingDetails;
  const card = toCard(b, now);
  const time12 = (t: string) => {
    if (!/^\d{2}:\d{2}$/.test(t)) return "";
    const [h = 0, m = 0] = t.split(":").map(Number);
    return ` at ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };
  const isCab = !d.tour && !d.experience;
  const lines: [string, string][] = [];
  if (d.tour) {
    if (d.tour.duration) lines.push(["Duration", d.tour.duration]);
    if (d.tour.tier) lines.push(["Package type", d.tour.tier]);
    lines.push(["Price", `${inr(d.tour.unitPrice)} per person`]);
  }
  if (d.experience) lines.push(["Package", d.experience.packageName]);
  if (d.experience?.cabs) lines.push(["Cabs", cabsText(d.experience.cabs)]);
  if (d.package) lines.push(["Package", `${d.package.title} (${d.package.days} day${d.package.days > 1 ? "s" : ""})`]);
  if (isCab && !d.package) lines.push(["Trip", d.label]);
  if (isCab) lines.push(["Route", `${b.fromPlace} → ${b.toPlace}`]);
  if (d.vehicle) lines.push(["Cab", `${d.vehicle.name} (${d.vehicle.seats} seats)`]);
  if (d.return) lines.push(["Return", `${d.return.date}${time12(d.return.time)}`]);
  if (b.pickupAddress) lines.push([d.service === "airport" && b.dropAddress ? "Pickup" : "Pickup address", b.pickupAddress]);
  if (b.dropAddress) lines.push(["Drop address", b.dropAddress]);
  if (b.flight) lines.push(["Flight", b.flight]);
  if (b.notes) lines.push(["Your note", b.notes]);

  const extras = [d.extraKm > 0 ? `${inr(d.extraKm)} per extra km` : "", d.extraHour > 0 ? `${inr(d.extraHour)} per extra hour` : ""].filter(Boolean).join(", ");
  let office = { phone: "", whatsapp: "" };
  try {
    const { phone, whatsapp } = (await getContact()).details;
    office = { phone, whatsapp };
  } catch (error) {
    console.error("[account] Could not read the office contact:", error);
  }
  return {
    ...card,
    expired: b.status === "expired" || (b.status === "pending_payment" && !card.holdUntil),
    contact: { name: b.name, phone: b.phone, email: b.email },
    lines,
    priceLines: (d.experience?.lines ?? []).map((l) => ({ label: `${l.qty} × ${l.label}`, amount: l.amount })),
    fareNote: d.fareNote ?? null,
    extras: isCab && extras ? extras : null,
    freeCancelHours: isCab ? d.freeCancelHours : null,
    canRequestCancel: card.status === "confirmed" && card.tab === "upcoming" && !card.cancelRequestedAt,
    payMode: b.payMode,
    payments: b.payments.map((p) => ({ paidAt: p.paidAt?.toISOString() ?? null, amount: Number(p.amount), method: p.method, id: p.cfPaymentId })),
    office,
  };
}
