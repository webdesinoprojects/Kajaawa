import "server-only";
import type { z } from "zod";
import { randomInt } from "node:crypto";
import { getFreshCabFares } from "@/features/cab-booking/server/cab-fares.service";
import type { CabQuote, TakenCabs } from "@/features/cab-booking/server/fare-engine";
import { addDays, areaOfPlace, clock, partAmount, instant, pickupProblem, returnProblem, toWhen, tripDates, type When } from "@/features/cab-booking/rules";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { getContact } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { getCashfreeEnv } from "@/config/server-env";
import { CashfreeError, createOrder, getOrder, type CashfreeOrder } from "@/server/payments/cashfree";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { isDatabaseDown } from "@/server/utils/with-error-handler";
import { createCabBookingSchema, createExperienceBookingSchema, createPackageBookingSchema, createTourBookingSchema, TOUR_PART_PERCENT, type CabBookingDetails, type CabTrip, type CreateExperienceBooking, type CreatePackageBooking, type CreateTourBooking } from "../bookings.schema";
import { tourSchema } from "@/content/tours/schema";
import { experienceSchema } from "@/content/experiences/schema";
import { guestProblem, guestSelection, quote as experienceQuote } from "@/features/experiences/pricing";
import { scheduleHoldExpiry } from "./booking-jobs";
import { holdingAt } from "./holds";

/**
 * Booking a cab or a taxi package (`POST /api/bookings/`). A booking is saved as `pending_payment`, holds
 * its cab until `holdUntil`, and gets a Cashfree order for the pay-now amount that ends at
 * the same moment. Only Cashfree's signed webhook (or the server asking Cashfree) confirms it.
 *
 * Steps: check the input → limit attempts → work out the fare from the database
 * (never from the browser, never from the cache) → in one transaction, lock the cab
 * type's days and the phone, check stock and the phone's unpaid bookings, save →
 * create the Cashfree order (if that fails, the cab is released at once: `expired`).
 */

/** At most this many booking attempts per connection every 10 minutes. */
const bookingAttempts = createRateLimiter("bookings", { windowMs: 10 * 60_000, max: 10 });

/**
 * Cashfree refuses an order that closes within 15 minutes, and the order closes when the
 * hold ends, so a hold is never shorter than this (even if an older setting says 15).
 */
const MIN_HOLD_MINUTES = 16;

/** One phone number may have this many unpaid bookings holding cabs at once. */
const MAX_UNPAID_PER_PHONE = 2;

export type BookingCreated = {
  ref: string;
  status: "pending_payment" | "confirmed" | "completed" | "expired" | "cancelled";
  total: number;
  payNow: number;
  balance: number;
  /** ISO time; unpaid after this, the cab is free again. */
  holdUntil: string;
  /** True when this submission was already saved (a double click or a retry). */
  repeat: boolean;
  /** Opens Cashfree's checkout in the browser; null once the booking can't be paid any more. */
  payment: { sessionId: string; mode: "sandbox" | "production" } | null;
};

const callUs = async () => `Please call us on ${(await getContact()).call.value}.`;

/** Who is booking: the logged-in customer (CUSTOMER_ACCOUNTS.md, Phase 4). */
export type BookingCustomer = { id: string; email: string };

export async function createBooking(raw: unknown, clientKey: string, customer: BookingCustomer): Promise<BookingCreated> {
  // 1. The input. Only what the customer chose; no price. The email is always the login
  //    email (decided 10 Dec 2026): whatever the browser sent is replaced before the check.
  if (typeof raw === "object" && raw !== null) {
    const body = raw as { customer?: unknown };
    body.customer = { ...(typeof body.customer === "object" && body.customer !== null ? body.customer : {}), email: customer.email };
  }
  const kind = typeof raw === "object" && raw !== null ? (raw as { kind?: unknown }).kind : undefined;
  const parsed = (kind === "taxi_package" ? createPackageBookingSchema : kind === "experience" ? createExperienceBookingSchema : kind === "tour" ? createTourBookingSchema : createCabBookingSchema).safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  const input = parsed.data as z.infer<typeof createCabBookingSchema> | CreatePackageBooking | CreateExperienceBooking | CreateTourBooking;
  const db = getDb();

  // 2. Already saved (double click, or a retry after a lost reply): the same answer again.
  const existing = await db.booking.findUnique({ where: { submissionId: input.submissionId } });
  if (existing) return startPayment(ownBooking(existing, customer), true);

  // Without Cashfree a hold could never be paid: don't take one.
  if (!getCashfreeEnv()) throw ApiError.serviceUnavailable(`Online payment isn't available right now. ${await callUs()}`);

  const limit = bookingAttempts.take(clientKey);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, `Too many booking attempts in a short time. ${await callUs()}`);

  // 3. The trip, the fare and the days the cab is taken, from today's data.
  const now = clock();
  const sale =
    "kind" in input && input.kind === "experience"
      ? await priceExperience(input, now)
      : "kind" in input && input.kind === "tour"
        ? await priceTour(input, now)
        : "kind" in input && input.kind === "taxi_package"
        ? await pricePackage(input, now)
        : await priceTrip((input as z.infer<typeof createCabBookingSchema>).trip, (input as z.infer<typeof createCabBookingSchema>).vehicle, now);
  // Experiences are paid in full; tours take an advance (decided 9 Dec 2026).
  const payMode = "payMode" in input ? input.payMode : "kind" in input && input.kind === "tour" ? "part" : "full";
  const total = sale.quote.fare;
  const payNow = payMode === "part" ? sale.quote.part : total;
  const holdMinutes = Math.max(sale.settings.holdMinutes, MIN_HOLD_MINUTES);
  const holdUntil = new Date(now + holdMinutes * 60_000);

  // 4. Mark holds that ran out (they already count as free; this keeps the statuses honest).
  await db.booking.updateMany({ where: { status: "pending_payment", holdUntil: { lte: new Date(now) } }, data: { status: "expired" } });

  // 5. Save, with the stock check in the same transaction. A new reference is tried if
  //    one is (very rarely) taken.
  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = newRef(now);
    try {
      const booking = await db.$transaction(async (tx) => {
        // Locks held until the transaction ends: two requests for the same cab type,
        // area and day (or the same phone) wait for each other, so the last cab can't be
        // sold twice. Taken in a fixed order, so two requests can't wait on each other forever.
        const locks = [...sale.days.map((d) => `cab-hold:${sale.areaId}:${sale.vehicleId}:${d}`), `booking-phone:${input.customer.phone}`].sort();
        for (const key of locks) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;

        const holding = holdingAt(new Date(now));
        const unpaid = await tx.booking.count({ where: { phone: input.customer.phone, status: "pending_payment", holdUntil: { gt: new Date(now) } } });
        if (unpaid >= MAX_UNPAID_PER_PHONE) {
          throw ApiError.conflict(`This number already has ${unpaid} bookings waiting for payment. Finish paying for one, or wait for it to expire (${holdMinutes} minutes). ${await callUs()}`);
        }
        for (const day of sale.days) {
          const taken = await tx.cabHold.count({ where: { vehicleId: sale.vehicleId, areaId: sale.areaId, date: day, booking: holding } });
          if (taken >= sale.stock) {
            throw new ApiError(409, "CONFLICT", `Sorry, every ${sale.details.vehicle?.name ?? "cab"} in ${sale.details.area} is booked on ${day}. Please choose another cab or date, or call us.`, { vehicle: "Sold out." });
          }
        }

        const c: { name: string; email: string; phone: string; pickupAddress?: string; dropAddress?: string; flight?: string; notes?: string } = input.customer;
        return tx.booking.create({
          data: {
            ref,
            submissionId: input.submissionId,
            customerId: customer.id,
            kind: "kind" in input ? input.kind : "cab",
            details: sale.details,
            pickupDate: sale.details.pickup.date,
            pickupTime: sale.details.pickup.time,
            fromPlace: sale.details.from,
            toPlace: sale.details.to,
            total,
            payNow,
            balance: total - payNow,
            payMode,
            name: c.name,
            email: c.email,
            phone: c.phone,
            pickupAddress: c.pickupAddress ?? "",
            dropAddress: c.dropAddress ?? null,
            flight: c.flight ?? null,
            notes: c.notes ?? null,
            holdUntil,
            holds: { create: sale.days.map((date) => ({ date, vehicleId: sale.vehicleId, areaId: sale.areaId })) },
          },
        });
      });
      // Marks it expired on time if unpaid. Never throws; without Redis the sweep does it.
      await scheduleHoldExpiry(booking.ref, booking.holdUntil);
      return startPayment(booking, false);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
        // The same submission saved by a parallel request: answer as a repeat.
        const same = await db.booking.findUnique({ where: { submissionId: input.submissionId } });
        if (same) return startPayment(ownBooking(same, customer), true);
        continue; // the reference was taken: try another
      }
      if (isDatabaseDown(error)) throw ApiError.serviceUnavailable(`We couldn't save your booking just now. ${await callUs()}`);
      throw error;
    }
  }
  throw new Error("Could not find a free booking reference after 5 tries.");
}

/**
 * "Pay now" from My bookings (CUSTOMER_ACCOUNTS.md, Phase 6): the payment page again for the
 * customer's own booking that is still held, the same way a repeated submission gets it.
 * Another customer's booking, or an unknown ref → 404. No longer payable → `payment: null`.
 */
export async function resumeBookingPayment(ref: string, customerId: string): Promise<BookingCreated> {
  const booking = await getDb().booking.findFirst({ where: { ref: ref.trim().toUpperCase(), customerId } });
  if (!booking) throw ApiError.notFound("No booking with this reference in your account.");
  return startPayment(booking, true);
}

/** A repeated submission only ever answers the customer who made it (never another's payment page). */
function ownBooking<T extends { customerId: string | null }>(booking: T, customer: BookingCustomer): T {
  if (booking.customerId !== customer.id) throw ApiError.conflict("This booking was started by someone else. Reload the page and try again.");
  return booking;
}

type SavedBooking = {
  id: string;
  ref: string;
  status: BookingCreated["status"];
  total: number;
  payNow: number;
  balance: number;
  holdUntil: Date;
  name: string;
  email: string;
  phone: string;
  fromPlace: string;
  toPlace: string;
  pickupDate: string;
  pickupTime: string;
  paymentSessionId: string | null;
};

function created(b: SavedBooking, repeat: boolean, sessionId: string | null): BookingCreated {
  const mode = getCashfreeEnv()?.CASHFREE_ENV;
  return {
    ref: b.ref,
    status: b.status,
    total: b.total,
    payNow: b.payNow,
    balance: b.balance,
    holdUntil: b.holdUntil.toISOString(),
    repeat,
    payment: sessionId && mode && b.status === "pending_payment" ? { sessionId, mode } : null,
  };
}

/**
 * Gives a pending booking its Cashfree order, or the one it already has (a repeated
 * request). If Cashfree can't be reached or refuses, the cab is released at once
 * (decided 8 Dec 2026: status `expired`, with the reason in `statusNote`) and the
 * customer is asked to call: no hold is left that nobody can pay.
 */
async function startPayment(b: SavedBooking, repeat: boolean): Promise<BookingCreated> {
  if (b.status !== "pending_payment" || b.holdUntil.getTime() <= clock()) return created(b, repeat, null);
  if (b.paymentSessionId) return created(b, repeat, b.paymentSessionId);

  const env = getCashfreeEnv();
  let order: CashfreeOrder;
  try {
    if (!env) throw new CashfreeError(0, "off", "Cashfree keys are not set");
    const base = env.PAYMENT_BASE_URL;
    const input = {
      orderId: b.ref,
      amount: b.payNow,
      // Cashfree: customer id 3–50 letters/digits; name 3–100 characters.
      customer: { id: `p${b.phone}`, name: b.name.length >= 3 ? b.name : `${b.name} (guest)`, email: b.email, phone: b.phone },
      returnUrl: `${base}/booking/${b.ref}/`,
      // Cashfree only posts to https; locally (http) there is no webhook and the sweep asks Cashfree instead.
      ...(base.startsWith("https://") ? { notifyUrl: `${base}/api/payments/cashfree/webhook/` } : {}),
      expiresAt: b.holdUntil,
      note: `${b.fromPlace} to ${b.toPlace}, ${b.pickupDate} ${b.pickupTime}`,
    };
    try {
      order = await createOrder(input);
    } catch (error) {
      // Made by an earlier try whose answer was lost: use that one.
      if (error instanceof CashfreeError && error.status === 409) order = await getOrder(b.ref);
      else throw error;
    }
  } catch (error) {
    const reason = error instanceof CashfreeError ? `${error.code}: ${error.message}` : error instanceof Error ? error.message : String(error);
    console.error(`[payments] Could not create the Cashfree order for ${b.ref}; releasing the cab. ${reason}`);
    await getDb().booking.updateMany({
      where: { id: b.id, status: "pending_payment" },
      data: { status: "expired", holdUntil: new Date(clock()), statusNote: `Payment couldn't start: ${reason}`.slice(0, 500) },
    });
    throw ApiError.serviceUnavailable(`We couldn't start the payment just now, so nothing was booked. Please try again in a minute. ${await callUs()}`);
  }

  await getDb().booking.update({ where: { id: b.id }, data: { cfOrderId: order.cf_order_id, paymentSessionId: order.payment_session_id } });
  return created(b, repeat, order.payment_session_id);
}

/** No 0/O, 1/I/L: easy to read out on the phone. */
const REF_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** "KJ-2612-4F7Q": KJ, year and month in India time, 4 random characters. */
function newRef(now: number): string {
  const [y, m] = toWhen(new Date(now)).date.split("-");
  const tail = Array.from({ length: 4 }, () => REF_LETTERS[randomInt(REF_LETTERS.length)]).join("");
  return `KJ-${y!.slice(2)}${m}-${tail}`;
}


/**
 * How many cabs are taken on these days, by area and cab type, for the search results'
 * "sold out". Read fresh on every search (never cached). The booking API counts again,
 * under a lock, when someone actually books.
 */
export async function takenCabs(days: string[]): Promise<TakenCabs> {
  if (!days.length) return () => 0;
  const holds = await getDb().cabHold.findMany({
    where: { date: { in: days }, booking: holdingAt(new Date()) },
    select: { date: true, vehicle: { select: { key: true } }, area: { select: { name: true } } },
  });
  const counts = new Map<string, number>();
  for (const h of holds) {
    const key = `${h.area.name}|${h.vehicle.key}|${h.date}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return (area, vehicle, date) => counts.get(`${area}|${vehicle}|${date}`) ?? 0;
}

/**
 * Checks the trip against today's rules and works out its fare from the database.
 * Throws 422 (with a field) when the trip or cab can't be booked online.
 */
async function priceTrip(trip: CabTrip, vehicle: string, now: number) {
  const fares = await getFreshCabFares();
  const s = fares.settings;
  const refuse = (field: string, message: string): never => {
    throw ApiError.validation({ [field]: message }, message);
  };

  if (!instant(trip.pickup)) refuse("trip.pickup", "That pickup date and time is not valid.");
  const problem = pickupProblem(trip.pickup, trip.service, s, now);
  if (problem) refuse("trip.pickup", problem);

  let quotes: CabQuote[];
  let label: string;
  let from: string;
  let to: string;
  let ret: When | null = null;
  let hours: number | null = null;

  if (trip.service === "outstation") {
    const route = fares.findRoute(trip.from, trip.to);
    if (!route) return refuse("trip.to", `We do not have an online fare for ${trip.from} to ${trip.to}. ${await callUs()}`);
    if (trip.trip === "round") {
      if (!trip.return) return refuse("trip.return", "Please choose a return date and time.");
      const r = returnProblem(trip.pickup, trip.return, s, now);
      if (r) refuse("trip.return", r);
      ret = trip.return;
    }
    quotes = fares.outstationQuotes(route, { trip: trip.trip, pickup: trip.pickup, ret });
    label = trip.trip === "round" ? "Outstation Round Trip" : "Outstation One Way Trip";
    ({ from, to } = route);
  } else if (trip.service === "airport") {
    const found = fares.airportQuotes(trip.dir, trip.from, trip.to, trip.pickup);
    if (!found) return refuse("trip.to", `We do not have an online fare for ${trip.from} to ${trip.to}. ${await callUs()}`);
    quotes = found.quotes;
    label = trip.dir === "from" ? "Airport Pickup" : "Airport Drop";
    ({ from, to } = trip);
  } else {
    if (!fares.serves(trip.city)) return refuse("trip.city", `We do not have an online fare for an hourly rental in ${trip.city}. ${await callUs()}`);
    const found = fares.hourlyQuotes(trip.slab, trip.city, trip.pickup);
    if (!found) return refuse("trip.slab", "Please choose an hourly package.");
    quotes = found.quotes;
    hours = found.slab.hours;
    label = `Hourly Rental · ${found.slab.hours} Hrs ${found.slab.km} Km`;
    from = trip.city;
    to = "Back to pickup point";
  }

  const quote = quotes.find((q) => q.vehicle.id === vehicle);
  if (!quote) return refuse("vehicle", "This cab isn't offered for this trip. Please choose another.");

  // The stock is counted in the area the cab starts from (the same place the search uses).
  const area = areaOfPlace(fares.catalog.areas, from);
  if (!area) return refuse("trip.from", `We have no cabs based in ${from}. ${await callUs()}`);
  const stock = area.stock[vehicle] ?? 0;
  if (stock < 1) return refuse("vehicle", `We have no ${quote.vehicle.name} in ${area.name}. Please choose another cab.`);

  const db = getDb();
  const [vehicleRow, areaRow] = await Promise.all([
    db.cabVehicle.findUnique({ where: { key: vehicle }, select: { id: true } }),
    db.cabServiceArea.findUnique({ where: { name: area.name }, select: { id: true } }),
  ]);
  if (!vehicleRow || !areaRow) return refuse("vehicle", "This cab was just changed. Please search again.");

  const days = tripDates(trip.pickup, ret);
  const details: CabBookingDetails = {
    service: trip.service,
    label,
    from,
    to,
    pickup: trip.pickup,
    return: ret,
    days,
    area: area.name,
    vehicle: { key: vehicle, name: quote.vehicle.name, category: quote.vehicle.category, seats: quote.vehicle.seats },
    fare: quote.fare,
    fareNote: quote.note ?? null,
    km: quote.km,
    hours,
    extraKm: quote.vehicle.extraKm,
    extraHour: quote.vehicle.extraHour,
    partPercent: s.partPercent,
    freeCancelHours: s.freeCancelHours,
  };
  return { quote, settings: s, details, days, stock, vehicleId: vehicleRow.id, areaId: areaRow.id };
}

/**
 * A taxi package, priced from today's data: the price is per cab for the whole trip, and
 * the cab is held for every day of it, in the area the package starts from (decided
 * 9 Dec 2026, the same rule as cabs). Part payment is `packagePartPercent`; the balance
 * is paid to the driver at pickup.
 */
async function pricePackage(input: CreatePackageBooking, now: number) {
  const fares = await getFreshCabFares();
  const s = fares.settings;
  const refuse = (field: string, message: string): never => {
    throw ApiError.validation({ [field]: message }, message);
  };

  const pkg = fares.packageBySlug(input.package);
  if (!pkg) return refuse("package", `This package isn't available online any more. ${await callUs()}`);
  if (!pkg.onlineBooking) return refuse("package", `This package is booked through an enquiry. ${await callUs()}`);
  if (!instant(input.pickup)) refuse("pickup", "That travel date and time is not valid.");
  const problem = pickupProblem(input.pickup, "sightseeing", s, now);
  if (problem) refuse("pickup", problem);

  const option = fares.packageOptions(pkg).find((o) => o.vehicle.id === input.vehicle);
  if (!option) return refuse("vehicle", "This cab isn't offered for this package. Please choose another.");
  if (input.adults > option.vehicle.seats) refuse("adults", `${option.vehicle.name} seats ${option.vehicle.seats}. Choose a bigger cab or ask us for a custom trip.`);

  const area = areaOfPlace(fares.catalog.areas, pkg.start);
  if (!area) return refuse("package", `This package can't be booked online right now. ${await callUs()}`);
  const stock = area.stock[input.vehicle] ?? 0;
  if (stock < 1) return refuse("vehicle", `We have no ${option.vehicle.name} in ${area.name}. Please choose another cab.`);

  const db = getDb();
  const [vehicleRow, areaRow] = await Promise.all([
    db.cabVehicle.findUnique({ where: { key: input.vehicle }, select: { id: true } }),
    db.cabServiceArea.findUnique({ where: { name: area.name }, select: { id: true } }),
  ]);
  if (!vehicleRow || !areaRow) return refuse("vehicle", "This cab was just changed. Please reload the page.");

  const days = Array.from({ length: pkg.days }, (_, i) => addDays(input.pickup.date, i));
  const details: CabBookingDetails = {
    service: "package",
    label: `Taxi package · ${pkg.nights ? `${pkg.nights}N/${pkg.days}D` : `${pkg.days} day${pkg.days > 1 ? "s" : ""}`}`,
    from: pkg.start,
    to: pkg.end,
    pickup: input.pickup,
    return: null,
    days,
    area: area.name,
    vehicle: { key: input.vehicle, name: option.vehicle.name, category: option.vehicle.category, seats: option.vehicle.seats },
    fare: option.price,
    fareNote: null,
    km: 0,
    hours: null,
    extraKm: 0,
    extraHour: 0,
    partPercent: s.packagePartPercent,
    freeCancelHours: s.freeCancelHours,
    package: { slug: pkg.slug, title: pkg.title, days: pkg.days, nights: pkg.nights },
    travellers: { adults: input.adults, children: input.children },
  };
  return { quote: { fare: option.price, part: option.part }, settings: s, details, days, stock, vehicleId: vehicleRow.id, areaId: areaRow.id };
}

/** Experiences are booked from tomorrow (India time) up to a year ahead. */
const EXPERIENCE_DAYS_AHEAD = 365;

/**
 * An experience, priced from today's data with the same maths as the page's picker
 * (`features/experiences/pricing.ts`). Paid in full; no stock and no cab (decided 9 Dec
 * 2026: no daily limit for now). A group size with no price ("ask for a quote") is refused:
 * the page sends those to the enquiry form instead.
 */
async function priceExperience(input: CreateExperienceBooking, now: number) {
  const s = (await getFreshCabFares()).settings; // the hold time and the free-cancellation note are shared
  const refuse = (field: string, message: string): never => {
    throw ApiError.validation({ [field]: message }, message);
  };

  const row = await getDb().experience.findUnique({ where: { slug: input.experience, status: "published" }, select: { slug: true, title: true, location: true, content: true } });
  const parsed = row ? experienceSchema.safeParse({ ...(row.content as object), slug: row.slug }) : null;
  if (!row || !parsed?.success) return refuse("experience", `This experience can't be booked online right now. ${await callUs()}`);
  const experience = parsed.data;
  const pkg = experience.packages.find((p) => p.id === input.package);
  if (!pkg) return refuse("package", "This package was just changed. Please reload the page and choose again.");
  if (!pkg.onlineBooking) return refuse("package", `This package is booked through an enquiry. ${await callUs()}`);

  const today = toWhen(new Date(now)).date;
  if (input.date <= today) refuse("date", "Please choose a date from tomorrow.");
  if (input.date > addDays(today, EXPERIENCE_DAYS_AHEAD)) refuse("date", "Bookings open up to a year ahead.");

  // Adults and children, as on a tour: a group size, or a count of the adult and child prices.
  const problem = guestProblem(pkg, input.adults, input.children);
  if (problem) return refuse(problem.field, problem.message);
  const q = experienceQuote(pkg, guestSelection(pkg, input.adults, input.children));
  if (q.total == null || q.total < 1) return refuse("adults", `This group size needs a quote. Please send us an enquiry, or ${(await callUs()).replace(/^Please c/, "c")}`);

  const details: CabBookingDetails = {
    service: "experience",
    label: `Experience · ${pkg.name}`,
    from: row.location || experience.location.name || experience.title,
    to: experience.title,
    pickup: { date: input.date, time: "" },
    return: null,
    days: [input.date],
    area: "",
    fare: q.total,
    fareNote: q.lines.length > 1 ? q.lines.map((l) => `${l.qty} × ${l.label}`).join(", ") : null,
    km: 0,
    hours: null,
    extraKm: 0,
    extraHour: 0,
    partPercent: 100,
    freeCancelHours: s.freeCancelHours,
    experience: { slug: experience.slug, title: experience.title, packageId: pkg.id, packageName: pkg.name, people: input.adults + input.children, lines: q.lines },
    travellers: { adults: input.adults, children: input.children },
  };
  // No stock: no days are held, so only the phone lock applies.
  return { quote: { fare: q.total, part: q.total }, settings: s, details, days: [] as string[], stock: 0, vehicleId: "", areaId: "" };
}

/** Tours are booked from tomorrow (India time) up to a year ahead. */
const TOUR_DAYS_AHEAD = 365;

/**
 * A tour, priced from today's data: the chosen price per person × adults and children
 * (children are charged like adults). The advance is `TOUR_PART_PERCENT`; the office collects
 * the rest before the trip. No stock and no cab, so no daily limit (decided 9 Dec 2026). The
 * price is checked by its place in the tour's list and by its name: if the list changed since
 * the page loaded, the customer is asked to reload, never charged a different price silently.
 */
async function priceTour(input: CreateTourBooking, now: number) {
  const s = (await getFreshCabFares()).settings; // the hold time is shared
  const refuse = (field: string, message: string): never => {
    throw ApiError.validation({ [field]: message }, message);
  };

  const row = await getDb().tour.findUnique({ where: { slug: input.tour, status: "published" }, select: { slug: true, content: true } });
  const parsed = row ? tourSchema.safeParse({ ...(row.content as object), slug: row.slug }) : null;
  if (!row || !parsed?.success) return refuse("tour", `This tour can't be booked online right now. ${await callUs()}`);
  const tour = parsed.data;

  if (!tour.price.onlineBooking) return refuse("tour", `This tour is booked through an enquiry. ${await callUs()}`);
  const tier = tour.price.tiers[input.tier];
  if (!tier || tier.amount == null) return refuse("tier", "This price isn't available any more. Please reload the page and choose again.");
  if ((tier.name ?? "") !== input.tierName) return refuse("tier", "The prices on this tour were just changed. Please reload the page and choose again.");

  const { adultsMax, childrenMax } = tour.enquiry;
  if (adultsMax != null && input.adults > adultsMax) refuse("adults", `We take up to ${adultsMax} adults online. For a bigger group, please call us.`);
  if (childrenMax != null && input.children > childrenMax) refuse("children", `We take up to ${childrenMax} children online. For a bigger group, please call us.`);

  const today = toWhen(new Date(now)).date;
  if (input.date <= today) refuse("date", "Please choose a start date from tomorrow.");
  if (input.date > addDays(today, TOUR_DAYS_AHEAD)) refuse("date", "Bookings open up to a year ahead.");

  const people = input.adults + input.children;
  const total = tier.amount * people;
  // "5 Days / 4 Nights" → 5 days. A tour with no readable length counts as one day (this decides when it is marked completed).
  const length = Math.min(Math.max(Number(/(\d+)\s*days?/i.exec(tour.duration?.value ?? "")?.[1]) || 1, 1), 60);
  const days = Array.from({ length }, (_, i) => addDays(input.date, i));
  const tierName = tier.name ?? "";

  const details: CabBookingDetails = {
    service: "tour",
    label: tierName ? `Tour · ${tierName}` : "Tour",
    from: "Tour",
    to: tour.title,
    pickup: { date: input.date, time: "" },
    return: null,
    days,
    area: "",
    fare: total,
    fareNote: `${people} × ₹${new Intl.NumberFormat("en-IN").format(tier.amount)}`,
    km: 0,
    hours: null,
    extraKm: 0,
    extraHour: 0,
    partPercent: TOUR_PART_PERCENT,
    freeCancelHours: s.freeCancelHours,
    travellers: { adults: input.adults, children: input.children },
    tour: { slug: tour.slug, title: tour.title, duration: tour.duration?.value ?? null, tier: tierName, unitPrice: tier.amount, people },
  };
  // No stock: no days are held, so only the phone lock applies.
  return { quote: { fare: total, part: partAmount(total, TOUR_PART_PERCENT) }, settings: s, details, days: [] as string[], stock: 0, vehicleId: "", areaId: "" };
}
