import { unifiedTourSchema } from "@/content/tours/unified-schema";
import { tourAsExperience } from "@/features/tours/tour-as-experience";
import "server-only";
import type { z } from "zod";
import { randomInt } from "node:crypto";
import { getFreshCabFares } from "@/features/cab-booking/server/cab-fares.service";
import type { CabQuote } from "@/features/cab-booking/server/fare-engine";
import { cityOfPlace } from "@/features/cab-booking/stock-pools";
import { cityStockOn } from "@/features/cab-booking/server/cab-stock.service";
import { addDays, clock, partAmount, instant, pickupProblem, returnProblem, toWhen, tripDates, type When } from "@/features/cab-booking/rules";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { getContact } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { getCashfreeEnv } from "@/config/server-env";
import { CashfreeError, createOrder, getOrder, type CashfreeOrder } from "@/server/payments/cashfree";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { isDatabaseDown } from "@/server/utils/with-error-handler";
import { createCabBookingSchema, createExperienceBookingSchema, createPackageBookingSchema, type CabBookingDetails, type CabTrip, type CreateExperienceBooking, type CreatePackageBooking } from "../bookings.schema";
import { experienceSchema } from "@/content/experiences/schema";
import { cabOf, guestProblem, guestSelection, quote as experienceQuote } from "@/features/experiences/pricing";
import { stockDates, stockItemOf, stockNights, stockProblem, tourDays, unitsFor, type StockItem } from "@/features/tours/inventory";
import { freeOn, stockLock } from "@/features/tours/server/tour-stock.service";
import { scheduleHoldExpiry } from "./booking-jobs";
import { holdingAt } from "./holds";

/**
 * Booking a cab or a taxi package (`POST /api/bookings/`). A booking is saved as `pending_payment`, holds
 * its cab until `holdUntil`, and gets a Cashfree order for the pay-now amount that ends at
 * the same moment. Only Cashfree's signed webhook (or the server asking Cashfree) confirms it.
 *
 * Steps: check the input → limit attempts → work out the fare from the database
 * (never from the browser, never from the cache) → in one transaction, lock the cab
 * type's days in the trip's stock and the phone, check stock and the phone's unpaid bookings, save →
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

/** One email may have this many unpaid bookings holding cabs at once (18 Dec 2026). */
const MAX_UNPAID_PER_EMAIL = 2;

/** One connection may have this many unpaid bookings holding cabs at once (18 Dec 2026). */
const MAX_UNPAID_PER_CONNECTION = 3;

/**
 * Each connection's recent booking references, so its unpaid ones can be counted (bookings
 * keep no address of their own; a restart only forgets them, which errs towards the
 * customer). Kept across hot reloads like the rate limits.
 */
const connectionStore = globalThis as typeof globalThis & { __kajaawaConnectionBookings?: Map<string, { ref: string; until: number }[]> };

function connectionRefs(clientKey: string, now: number): string[] {
  const map: Map<string, { ref: string; until: number }[]> = (connectionStore.__kajaawaConnectionBookings ??= new Map());
  const live = (map.get(clientKey) ?? []).filter((b) => b.until > now);
  if (live.length) map.set(clientKey, live);
  else map.delete(clientKey);
  return live.map((b) => b.ref);
}

function rememberConnectionBooking(clientKey: string, ref: string, until: number): void {
  const map: Map<string, { ref: string; until: number }[]> = (connectionStore.__kajaawaConnectionBookings ??= new Map());
  if (map.size >= 10_000) map.clear();
  map.set(clientKey, [...(map.get(clientKey) ?? []), { ref, until }]);
}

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

/**
 * `customer` is the logged-in customer, or null: since 18 Dec 2026 anyone can book without an
 * email code (the code is only for seeing bookings). A guest's booking joins the account of
 * its email at once if there is one, else when that email first logs in (linkGuestBookings).
 */
export async function createBooking(raw: unknown, clientKey: string, customer: BookingCustomer | null): Promise<BookingCreated> {
  // 1. The input. Only what the customer chose; no price. Logged in, the email is always the
  //    login email (decided 10 Dec 2026, kept 18 Dec 2026): whatever the browser sent is
  //    replaced before the check.
  if (customer && typeof raw === "object" && raw !== null) {
    const body = raw as { customer?: unknown };
    body.customer = { ...(typeof body.customer === "object" && body.customer !== null ? body.customer : {}), email: customer.email };
  }
  const kind = typeof raw === "object" && raw !== null ? (raw as { kind?: unknown }).kind : undefined;
  // Every tour (and experience) is booked as "experience": by package (one tour list, 18 Dec 2026).
  const parsed = (kind === "taxi_package" ? createPackageBookingSchema : kind === "experience" ? createExperienceBookingSchema : createCabBookingSchema).safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  const input = parsed.data as z.infer<typeof createCabBookingSchema> | CreatePackageBooking | CreateExperienceBooking;
  const db = getDb();

  // 2. Already saved (double click, or a retry after a lost reply): the same answer again.
  const existing = await db.booking.findUnique({ where: { submissionId: input.submissionId } });
  if (existing) return startPayment(ownBooking(existing, customer, input.customer.email), true);

  // Without Cashfree a hold could never be paid: don't take one.
  if (!getCashfreeEnv()) throw ApiError.serviceUnavailable(`Online payment isn't available right now. ${await callUs()}`);

  const limit = bookingAttempts.take(clientKey);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, `Too many booking attempts in a short time. ${await callUs()}`);

  // 3. The trip, the fare and the days the cab is taken, from today's data.
  const now = clock();
  const sale =
    "kind" in input && input.kind === "experience"
      ? await priceExperience(input, now)
      : "kind" in input && input.kind === "taxi_package"
        ? await pricePackage(input, now)
        : await priceTrip((input as z.infer<typeof createCabBookingSchema>).trip, (input as z.infer<typeof createCabBookingSchema>).vehicle, now);
  // A tour (one list with experiences since 18 Dec 2026) is paid as its own setting says; the rest in full.
  const salePayMode = (sale as { payMode?: "part" | "full" }).payMode;
  const payMode = "payMode" in input ? input.payMode : (salePayMode ?? "full");
  const total = sale.quote.fare;
  // A tour package's inventory item (tents, rooms…; 29 Dec 2026), or null: no limit.
  const tourStock = (sale as { tourStock?: TourStockUse | null }).tourStock ?? null;
  const payNow = payMode === "part" ? sale.quote.part : total;
  const holdMinutes = Math.max(sale.settings.holdMinutes, MIN_HOLD_MINUTES);
  const holdUntil = new Date(now + holdMinutes * 60_000);

  // The account it goes into: the logged-in one, else the one its email already has (if any).
  const accountId = customer?.id ?? (await db.customer.findUnique({ where: { email: input.customer.email }, select: { id: true } }))?.id ?? null;
  // Without a known address (no proxy header, e.g. on a laptop) every visitor would share
  // one key, so the per-connection limit is skipped then.
  const connection = clientKey && clientKey !== "unknown" ? clientKey : null;

  // 4. Mark holds that ran out (they already count as free; this keeps the statuses honest).
  await db.booking.updateMany({ where: { status: "pending_payment", holdUntil: { lte: new Date(now) } }, data: { status: "expired" } });

  // 5. Save, with the stock check in the same transaction. A new reference is tried if
  //    one is (very rarely) taken.
  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = newRef(now);
    try {
      const booking = await db.$transaction(async (tx) => {
        // Locks held until the transaction ends: two requests for the same cab type,
        // city and day (or the same phone) wait for each other, so the last cab can't be
        // sold twice. Taken in a fixed order, so two requests can't wait on each other forever.
        const locks = [
          ...sale.days.map((d) => `cab-hold:city:${sale.cityId}:${sale.vehicleId}:${d}`),
          ...(tourStock?.dates.map((d) => stockLock(tourStock.tourId, tourStock.item.id, d)) ?? []),
          `booking-phone:${input.customer.phone}`,
          `booking-email:${input.customer.email}`,
          ...(connection ? [`booking-connection:${connection}`] : []),
        ].sort();
        for (const key of locks) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;

        const holding = holdingAt(new Date(now));
        const unpaid = await tx.booking.count({ where: { phone: input.customer.phone, status: "pending_payment", holdUntil: { gt: new Date(now) } } });
        if (unpaid >= MAX_UNPAID_PER_PHONE) {
          throw ApiError.conflict(`This number already has ${unpaid} bookings waiting for payment. Finish paying for one, or wait for it to expire (${holdMinutes} minutes). ${await callUs()}`);
        }
        // Booking needs no email code since 18 Dec 2026, so the email and the connection are
        // limited too: real customers book once and pay, so they never meet these.
        const waiting = { status: "pending_payment" as const, holdUntil: { gt: new Date(now) } };
        const unpaidByEmail = await tx.booking.count({ where: { email: input.customer.email, ...waiting } });
        if (unpaidByEmail >= MAX_UNPAID_PER_EMAIL) {
          throw ApiError.conflict(`This email already has ${unpaidByEmail} bookings waiting for payment. Finish paying for one, or wait for it to expire (${holdMinutes} minutes). ${await callUs()}`);
        }
        const recent = connection ? connectionRefs(connection, now) : [];
        const unpaidHere = recent.length ? await tx.booking.count({ where: { ref: { in: recent }, ...waiting } }) : 0;
        if (unpaidHere >= MAX_UNPAID_PER_CONNECTION) {
          throw ApiError.conflict(`You already have ${unpaidHere} bookings waiting for payment. Finish paying for one, or wait for it to expire (${holdMinutes} minutes). ${await callUs()}`);
        }
        for (const day of sale.days) {
          // Stock by city and date (21 Dec 2026): every trip starting in the pickup's city shares
          // its cabs.
          const stock = await cityStockOn(tx, sale.cityId, sale.vehicleId, day);
          const taken = await tx.cabHold.count({ where: { vehicleId: sale.vehicleId, cityId: sale.cityId, date: day, booking: holding } });
          if (taken >= stock) {
            throw new ApiError(409, "CONFLICT", `Sorry, every ${sale.details.vehicle?.name ?? "cab"} for this trip is booked on ${day}. Please choose another cab or date, or call us.`, { vehicle: "Sold out." });
          }
        }

        if (tourStock) {
          const free = Math.min(...(await freeOn(tx, tourStock.tourId, tourStock.item, tourStock.dates, new Date(now))).values());
          const short = stockProblem(tourStock.item, free, tourStock.people);
          if (short) throw new ApiError(409, "CONFLICT", short, { date: short });
        }

        const c: { name: string; email: string; phone: string; pickupAddress?: string; dropAddress?: string; notes?: string } = input.customer;
        return tx.booking.create({
          data: {
            ref,
            submissionId: input.submissionId,
            customerId: accountId,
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
            notes: c.notes ?? null,
            holdUntil,
            holds: { create: sale.days.map((date) => ({ date, vehicleId: sale.vehicleId, areaId: sale.areaId, cityId: sale.cityId })) },
            ...(tourStock ? { tourHolds: { create: tourStock.dates.map((date) => ({ date, tourId: tourStock.tourId, itemId: tourStock.item.id, qty: tourStock.qty })) } } : {}),
          },
        });
      });
      if (connection) rememberConnectionBooking(connection, booking.ref, booking.holdUntil.getTime());
      // Marks it expired on time if unpaid. Never throws; without Redis the sweep does it.
      await scheduleHoldExpiry(booking.ref, booking.holdUntil);
      return startPayment(booking, false);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
        // The same submission saved by a parallel request: answer as a repeat.
        const same = await db.booking.findUnique({ where: { submissionId: input.submissionId } });
        if (same) return startPayment(ownBooking(same, customer, input.customer.email), true);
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
/**
 * A repeat of this submission must come from the same person: the same account when logged
 * in, else the same email (a guest's submission id is random and known only to its form).
 */
function ownBooking<T extends { customerId: string | null; email: string }>(booking: T, customer: BookingCustomer | null, email: string): T {
  const same = customer ? booking.customerId === customer.id : booking.email === email;
  if (!same) throw ApiError.conflict("This booking was started by someone else. Reload the page and try again.");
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
    if (!fares.hourlyOf(trip.city).length) return refuse("trip.city", `We do not have an online fare for an hourly rental in ${trip.city}. ${await callUs()}`);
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

  // The cab comes from the city of its pickup place (stock by city and date, 21 Dec 2026).
  const city = await pickupCity(from);
  if (!city) return refuse("trip.from", `We have no cabs based in ${from}. ${await callUs()}`);
  const vehicleRow = await getDb().cabVehicle.findUnique({ where: { key: vehicle }, select: { id: true } });
  if (!vehicleRow) return refuse("vehicle", "This cab was just changed. Please search again.");

  const days = tripDates(trip.pickup, ret);
  const details: CabBookingDetails = {
    service: trip.service,
    label,
    from,
    to,
    pickup: trip.pickup,
    return: ret,
    days,
    area: city.name,
    vehicle: { key: vehicle, name: quote.vehicle.name, category: quote.vehicle.category, seats: quote.vehicle.seats },
    fare: quote.fare,
    fareNote: quote.note ?? null,
    km: quote.km,
    hours,
    extraKm: quote.vehicle.extraKm,
    extraHour: quote.vehicle.extraHour,
    partPercent: s.partPercent,
    freeCancelHours: freeCancelFor(trip.pickup, s.freeCancelHours),
  };
  return { quote, settings: s, details, days, vehicleId: vehicleRow.id, areaId: city.areaId, cityId: city.id };
}

/** The stock city whose cabs a trip from `place` uses, or none. */
async function pickupCity(place: string) {
  const cities = await getDb().cabStockCity.findMany({ select: { id: true, areaId: true, name: true, locations: { select: { name: true } } } });
  return cityOfPlace(cities, place) ?? null;
}

/**
 * A taxi package, priced from today's data: the price is per cab for the whole trip, and
 * the cab is held for every day of it, from the city the package starts in (decided
 * 9 Dec 2026, the same rule as cabs; city stock by date since 21 Dec 2026). Part payment is `packagePartPercent`; the balance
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

  // The cab comes from the city the package starts in, for every day of the trip (21 Dec 2026).
  const city = await pickupCity(pkg.start);
  if (!city) return refuse("package", `This package can't be booked online right now. ${await callUs()}`);
  const vehicleRow = await getDb().cabVehicle.findUnique({ where: { key: input.vehicle }, select: { id: true } });
  if (!vehicleRow) return refuse("vehicle", "This cab was just changed. Please reload the page.");

  const days = Array.from({ length: pkg.days }, (_, i) => addDays(input.pickup.date, i));
  const details: CabBookingDetails = {
    service: "package",
    label: `Taxi package · ${pkg.days} day${pkg.days > 1 ? "s" : ""}`,
    from: pkg.start,
    to: pkg.end,
    pickup: input.pickup,
    return: null,
    days,
    area: city.name,
    vehicle: { key: input.vehicle, name: option.vehicle.name, category: option.vehicle.category, seats: option.vehicle.seats },
    fare: option.price,
    fareNote: null,
    km: 0,
    hours: null,
    extraKm: 0,
    extraHour: 0,
    partPercent: s.packagePartPercent,
    freeCancelHours: freeCancelFor(input.pickup, s.freeCancelHours),
    package: { slug: pkg.slug, title: pkg.title, days: pkg.days, nights: pkg.nights },
    travellers: { adults: input.adults, children: input.children },
  };
  return { quote: { fare: option.price, part: option.part }, settings: s, details, days, vehicleId: vehicleRow.id, areaId: city.areaId, cityId: city.id };
}

/** What a tour booking takes from the tour's inventory: `qty` of the item on each of its nights. */
type TourStockUse = { tourId: string; item: StockItem; people: number; qty: number; dates: string[] };

/** Experiences are booked from tomorrow (India time) up to a year ahead. */
const EXPERIENCE_DAYS_AHEAD = 365;

/**
 * A tour's package (one tour list since 18 Dec 2026; the booking still says "experience"),
 * priced from today's data with the same maths as the page's picker
 * (`features/experiences/pricing.ts`). No cab; a package that uses an inventory item
 * holds it for its nights (29 Dec 2026), any other has no daily limit. It is paid as the tour's own setting says: in full, or an advance of its percentage
 * with the rest collected before the trip. A group size with no price ("ask for a quote") is
 * refused: the page sends those to the enquiry form instead. An experience not moved into the
 * tour list yet (scripts/switch-one-tour-list.ts) is read from its own table, paid in full.
 */
async function priceExperience(input: CreateExperienceBooking, now: number) {
  const s = (await getFreshCabFares()).settings; // the hold time and the free-cancellation note are shared
  const refuse = (field: string, message: string): never => {
    throw ApiError.validation({ [field]: message }, message);
  };

  const db = getDb();
  const tourRow = await db.tour.findUnique({ where: { slug: input.experience, status: "published" }, select: { id: true, slug: true, content: true } });
  const tourParsed = tourRow ? unifiedTourSchema.safeParse({ ...(tourRow.content as object), slug: tourRow.slug }) : null;
  const tour = tourParsed?.success ? tourParsed.data : null;
  const row = tour ? null : await db.experience.findUnique({ where: { slug: input.experience, status: "published" }, select: { slug: true, title: true, location: true, content: true } });
  const parsed = row ? experienceSchema.safeParse({ ...(row.content as object), slug: row.slug }) : null;
  if (!tour && (!row || !parsed?.success)) return refuse("experience", `This can't be booked online right now. ${await callUs()}`);
  const experience = tour ? tourAsExperience(tour) : parsed!.data!;
  const percent = tour?.payment.mode === "advance" ? (tour.payment.percent ?? null) : null;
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

  // A tour of several days holds them all ("5 Days / 4 Nights" → 5): this decides when it is marked completed.
  const length = tourDays(experience.duration);
  const isTour = tour?.type === "tour";
  const cab = cabOf(pkg);
  const people = input.adults + input.children;
  const item = tour && stockItemOf(tour, pkg);
  const tourStock: TourStockUse | null = tourRow && item ? { tourId: tourRow.id, item, people, qty: unitsFor(item, people), dates: stockDates(input.date, stockNights(item, tour.duration)) } : null;

  const details: CabBookingDetails = {
    service: isTour ? "tour" : "experience",
    label: `${isTour ? "Tour" : "Experience"} · ${pkg.name}`,
    from: row?.location || experience.location.name || (isTour ? "Tour" : experience.title),
    to: experience.title,
    pickup: { date: input.date, time: "" },
    return: null,
    days: Array.from({ length }, (_, i) => addDays(input.date, i)),
    area: "",
    fare: q.total,
    fareNote: q.lines.length > 1 || cab ? q.lines.map((l) => `${l.qty} × ${l.label}`).join(", ") : null,
    km: 0,
    hours: null,
    extraKm: 0,
    extraHour: 0,
    partPercent: percent ?? 100,
    freeCancelHours: s.freeCancelHours,
    experience: { slug: experience.slug, title: experience.title, packageId: pkg.id, packageName: pkg.name, people, lines: q.lines, ...(tourStock ? { stock: { name: tourStock.item.name, qty: tourStock.qty, nights: tourStock.dates.length } } : {}), ...(cab && q.cabs ? { cabs: { count: q.cabs, seats: cab.seats, ...(pkg.cab?.models ? { models: pkg.cab.models } : {}) } } : {}) },
    travellers: { adults: input.adults, children: input.children },
  };
  // No cab: no cab days are held.
  const payMode: "part" | "full" = percent ? "part" : "full";
  return { quote: { fare: q.total, part: percent ? partAmount(q.total, percent) : q.total }, settings: s, details, days: [] as string[], vehicleId: "", areaId: "", cityId: "", payMode, tourStock };
}


/**
 * The free-cancellation hours a cab booking keeps: none when the pickup is already closer than
 * that (21 Dec 2026), so the email, My bookings and the admin never promise a deadline that has
 * passed. Same rule as the Review sheet (app/cab-search/page.tsx).
 */
function freeCancelFor(pickup: When, hours: number): number {
  const at = instant(pickup);
  return hours && at && at.getTime() - hours * 3_600_000 > Date.now() ? hours : 0;
}
