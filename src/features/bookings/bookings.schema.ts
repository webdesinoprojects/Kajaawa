/**
 * What the browser sends to book a cab (`POST /api/bookings/`), and the shape of the
 * snapshot saved with each booking. Safe for the browser. The browser never sends a
 * price: the server works the fare out itself from what was chosen.
 */
import type { BookedTravellers } from "./travellers";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const time = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
const when = z.object({ date, time });
const place = z.string().trim().min(1, "Required.").max(100, "At most 100 characters.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters.`)
    .optional()
    .transform((v) => v || undefined);

/** Indian mobile number, with or without +91, spaces or dashes; saved as 10 digits. */
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^(\+?91)?[6-9]\d{9}$/.test(v), "Please enter a valid 10-digit mobile number.")
  .transform((v) => v.slice(-10));

/** Which trip, as the search results page knows it. */
export const cabTripSchema = z.discriminatedUnion("service", [
  z.object({ service: z.literal("outstation"), trip: z.enum(["oneway", "round"]), from: place, to: place, pickup: when, return: when.optional() }),
  z.object({ service: z.literal("airport"), dir: z.enum(["from", "to"]), from: place, to: place, pickup: when }),
  z.object({ service: z.literal("hourly"), city: place, slab: z.string().trim().min(1).max(60), pickup: when }),
]);
export type CabTrip = z.infer<typeof cabTripSchema>;

const common = {
  /** Made by the browser for each booking attempt (crypto.randomUUID()). */
  submissionId: z.uuid("Missing submission id. Reload the page and try again."),
  /** Cab type key, e.g. "sedan". */
  vehicle: z.string().trim().min(1, "Choose a cab.").max(60),
  payMode: z.enum(["part", "full"]),
  customer: z.object({
    name: z.string().trim().min(1, "Please enter your name.").max(100, "At most 100 characters."),
    phone,
    email: z.email("Please enter a valid email address.").max(254).transform((v) => v.toLowerCase()),
    /** Pickup address (for airport pickups: where to drop after landing is `dropAddress`). */
    pickupAddress: z.string().trim().min(1, "Please enter the address.").max(300, "At most 300 characters."),
    dropAddress: optionalText(300),
    notes: optionalText(1000),
  }),
};

export const createCabBookingSchema = z.object({ ...common, trip: cabTripSchema });
export type CreateCabBooking = z.infer<typeof createCabBookingSchema>;

/** A taxi package (`kind: "taxi_package"`): which package, which cab, when, how many people. */
export const createPackageBookingSchema = z.object({
  ...common,
  kind: z.literal("taxi_package"),
  /** The package's page address, e.g. "shillong-cherrapunji-2n-3d". */
  package: z.string().trim().min(1).max(120),
  pickup: when,
  adults: z.number({ error: "Enter the number of travellers." }).int().min(1, "At least 1 traveller.").max(40),
  children: z.number({ error: "Enter the number of children." }).int().min(0).max(20),
});
export type CreatePackageBooking = z.infer<typeof createPackageBookingSchema>;

/**
 * An experience (`kind: "experience"`): which experience and package, the adults and
 * children (as a tour booking), the date. Paid in full online (decided 9 Dec 2026); a package may use the tour's inventory.
 */
export const createExperienceBookingSchema = z.object({
  kind: z.literal("experience"),
  submissionId: common.submissionId,
  experience: z.string().trim().min(1).max(120),
  /** The package's id inside the experience. */
  package: z.string().trim().min(1).max(120),
  /** The same boxes as a tour booking; the server turns them into the package's price. */
  adults: z.number({ error: "Enter the number of travellers." }).int().min(1, "At least 1 traveller.").max(100),
  children: z.number({ error: "Enter the number of children." }).int().min(0).max(100),
  date,
  customer: z.object({
    name: common.customer.shape.name,
    phone,
    email: common.customer.shape.email,
    notes: optionalText(1000),
  }),
});
export type CreateExperienceBooking = z.infer<typeof createExperienceBookingSchema>;

/**
 * Tours (and experiences) are booked by package since 18 Dec 2026 (`createExperienceBookingSchema`),
 * paid as each tour's own setting says. Bookings made earlier the older way keep their details
 * (`details.tour`), which the pages and emails still show.
 */

/** Saved with each cab booking (`bookings.details`): the trip as it was sold. */
export type CabBookingDetails = {
  service: CabTrip["service"] | "package" | "experience" | "tour";
  /** "Outstation Round Trip", "Airport Pickup", "Hourly Rental · 4 Hrs 40 Km". */
  label: string;
  from: string;
  to: string;
  pickup: { date: string; time: string };
  return: { date: string; time: string } | null;
  /** The days the cab is taken (India time). */
  days: string[];
  /** Stock area; "" for experiences (no stock). */
  area: string;
  /** The cab; absent for experiences. */
  vehicle?: { key: string; name: string; category: string; seats: number };
  fare: number;
  /** "₹4,500 + 2 extra days × ₹2,000". */
  fareNote: string | null;
  km: number;
  hours: number | null;
  extraKm: number;
  extraHour: number;
  partPercent: number;
  freeCancelHours: number;
  /** Taxi packages only: what was sold and for how many. */
  package?: { slug: string; title: string; days: number; nights: number };
  travellers?: BookedTravellers;
  /** Experiences only: what was sold, with the picker's price lines. */
  experience?: { slug: string; title: string; packageId: string; packageName: string; people: number; lines: { label: string; qty: number; amount: number }[]; /** Priced per cab (24 Dec 2026): how many, and what one takes. */ cabs?: { count: number; seats: number; models?: string }; /** Only on bookings of 29–30 Dec 2026, when inventory was items (tents…). */ stock?: { name: string; qty: number; nights: number } };
  /** Tours only: what was sold. `tier` is the price's name ("" when it has none); `unitPrice` is per person. */
  tour?: { slug: string; title: string; duration: string | null; tier: string; unitPrice: number; people: number };
};

/** "2 cabs, up to 4 people each (Swift Dzire or similar)", for a package priced per cab. */
export const cabsText = (c: { count: number; seats: number; models?: string }) =>
  `${c.count} ${c.count === 1 ? "cab" : "cabs"}, up to ${c.seats} ${c.seats === 1 ? "person" : "people"}${c.count === 1 ? "" : " each"}${c.models ? ` (${c.models})` : ""}`;

/** What was booked, in a few words: the cab, the experience's package, or the tour's price tier. */
export const itemName = (d: Pick<CabBookingDetails, "vehicle" | "experience" | "tour">) => d.vehicle?.name ?? d.experience?.packageName ?? d.tour?.tier ?? "";

/** The longest reason a customer can give when asking to cancel. */
export const CANCEL_REASON_MAX = 500;
