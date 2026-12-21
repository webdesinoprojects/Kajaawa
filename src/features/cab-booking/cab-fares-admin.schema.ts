/**
 * What the admin sends when it saves cab fares, taxi packages, the booking settings
 * or the terms. Safe for the browser. Checks that need the database (does the cab
 * exist, is the city in a service area…) are in the services.
 */
import { z } from "zod";
import { GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE } from "@/ui/upload-photos";
import { rowDestinationsSchema, SERVICES } from "@/content/cab-booking/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const FARE_KINDS = ["vehicles", "routes", "transfers", "hourly", "areas"] as const;
export type FareKind = (typeof FARE_KINDS)[number];

export const PACKAGE_STATUS_LIST = ["published", "draft"] as const;
export type PackageStatus = (typeof PACKAGE_STATUS_LIST)[number];

const text = (max: number) => z.string().trim().min(1, "Required.").max(max, `At most ${max} characters.`);
const optionalText = (max: number) => z.string().trim().max(max, `At most ${max} characters.`);
const whole = (min: number, max: number) =>
  z.number({ error: "Enter a number." }).int("Whole numbers only.").min(min, `At least ${min}.`).max(max, `At most ${max}.`);
/** A fare in whole rupees. */
const money = whole(1, 10_000_000);
const charge = whole(0, 100_000);
const cabKey = text(60);
const slug = z.string().trim().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case letters, numbers and dashes only.");
const photo = z
  .string()
  .max(500)
  .regex(GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE);
const sortOrder = whole(0, 10_000).optional();

/** Refuses the same cab (or value) twice in one list; the error lands on the second one. */
function noRepeat<T>(of: (item: T) => string, message: string) {
  return (items: T[], ctx: z.RefinementCtx) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      const key = of(item).trim().toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", message, path: [i] });
      seen.add(key);
    });
  };
}
const onePerCab = <T extends { vehicle: string }>(item: z.ZodType<T>) =>
  z.array(item).max(40).superRefine(noRepeat<T>((f) => f.vehicle, "This cab is listed twice."));

export const vehicleSchema = z.object({
  name: text(100),
  category: optionalText(100),
  seats: whole(1, 60),
  ac: z.boolean(),
  extraKm: charge,
  extraHour: charge,
  waiting: charge,
  perExtraDay: charge,
  shape: z.enum(["hatch", "sedan", "suv", "van"]),
  image: photo.nullable().optional(),
  /** false = hidden from the website; its fares are kept. */
  active: z.boolean().default(true),
  sortOrder,
});

export const routeSchema = z.object({
  from: text(100),
  to: text(100),
  distanceKm: whole(0, 5000),
  duration: optionalText(40),
  /** Its /cars/<slug>/ page, if any. */
  page: slug.nullable().optional(),
  /** The destinations whose Cabs page lists this route (17 Dec 2026). */
  destinations: rowDestinationsSchema,
  fares: onePerCab(z.object({ vehicle: cabKey, oneWay: money, round: money.nullable().optional(), perExtraDay: charge.nullable().optional() })).refine((f) => f.length, "Add at least one cab fare."),
  sortOrder,
});

export const transferSchema = z.object({
  airport: text(100),
  area: text(100),
  distanceKm: whole(0, 5000),
  duration: optionalText(40),
  /** The destinations whose Cabs page lists this transfer (17 Dec 2026). */
  destinations: rowDestinationsSchema,
  fares: onePerCab(
    z.object({ vehicle: cabKey, pickup: money.nullable().optional(), drop: money.nullable().optional() }).refine((f) => f.pickup || f.drop, "Enter a pickup or a drop fare."),
  ).refine((f) => f.length, "Add at least one cab fare."),
  sortOrder,
});

export const hourlySchema = z.object({
  hours: whole(1, 72),
  km: whole(0, 2000),
  fares: onePerCab(z.object({ vehicle: cabKey, fare: money })).refine((f) => f.length, "Add at least one cab fare."),
  sortOrder,
});

export const areaSchema = z.object({
  name: text(100),
  cities: z.array(text(100)).min(1, "Add at least one city.").max(100).superRefine(noRepeat<string>((c) => c, "This city is listed twice.")),
  // No cab counts here: stock is per city (Admin → Cab inventory).
  /**
   * The state's stock cities (21 Dec 2026): each groups the pickup places that use its cabs,
   * e.g. Guwahati = Guwahati, Guwahati Airport, Guwahati City, Guwahati hotel. Its `id` keeps a saved
   * city (its stock and bookings) when the state is saved again.
   */
  stockCities: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        name: text(100),
        places: z.array(text(100)).max(100).superRefine(noRepeat<string>((c) => c, "This place is ticked twice.")),
      }),
    )
    .max(50)
    .superRefine(noRepeat<{ name: string }>((c) => c.name, "Two cities have this name."))
    .default([]),
  sortOrder,
});

export const FARE_SCHEMAS = { vehicles: vehicleSchema, routes: routeSchema, transfers: transferSchema, hourly: hourlySchema, areas: areaSchema } as const;
export type FareItems = { [K in FareKind]: z.output<(typeof FARE_SCHEMAS)[K]> };

export const bookingSettingsEditSchema = z.object({
  partPercent: whole(1, 100),
  packagePartPercent: whole(1, 100),
  // Cashfree only accepts an order that stays open over 15 minutes, and the order closes
  // when the hold ends (BOOKING_AND_PAYMENT.md 7d, decided 8 Dec 2026).
  holdMinutes: z
    .number({ error: "Enter a number." })
    .int("Whole numbers only.")
    .min(16, "At least 16: Cashfree needs a payment to stay open for over 15 minutes.")
    .max(1440, "At most 1440."),
  minLeadMinutes: whole(0, 10_080),
  maxAdvanceDays: whole(1, 730),
  serviceHours: z.object({ start: whole(0, 24), end: whole(0, 24), services: z.array(z.enum(SERVICES)) }),
  defaultPickupHour: whole(0, 23),
  freeCancelHours: whole(0, 720),
  airportFreeWait: whole(0, 600),
  hourlyCities: z.array(text(100)).max(50).superRefine(noRepeat<string>((c) => c, "This city is listed twice.")),
  /** The destinations each hourly city is listed on, by city name (17 Dec 2026); kept here so a save of these settings keeps them. */
  hourlyDestinations: z.record(z.string(), rowDestinationsSchema).default({}),
  dropNote: optionalText(600),
  locations: z.array(z.object({ id: slug, name: text(100), image: photo.nullish() })).max(100).superRefine(noRepeat<{ id: string }>((l) => l.id, "This location is listed twice.")),
});

const terms = z.array(z.tuple([text(300), optionalText(2000)])).max(40);
export const termsEditSchema = z.object({
  notices: z.array(text(600)).max(20),
  sections: z.object({ inclusions: terms, exclusions: terms, cab: terms, cancellation: terms, luggage: terms, other: terms }),
});

export const taxiPackageSchema = z.object({
  title: text(150),
  /** The page's description for Google and link previews. */
  excerpt: optionalText(160),
  /** The page title Google shows, and the share photo; empty = automatic (title + "Taxi Package", the cover photo). */
  seo: z.object({ title: optionalText(70).optional(), image: photo.nullish() }).default({}),
  about: z.array(text(3000)).max(20),
  days: whole(1, 60),
  nights: whole(0, 60),
  start: text(100),
  end: text(100),
  places: z.array(text(100)).max(40),
  locations: z.array(slug).min(1, "Choose at least one location.").max(20),
  /** The destination in the page's breadcrumb; none = Home > Taxi packages. */
  destination: slug.optional(),
  /** The destinations whose Cabs page lists this package (17 Dec 2026). */
  destinations: rowDestinationsSchema,
  cover: photo,
  gallery: z.array(photo).max(30),
  itinerary: z.array(z.object({ title: text(200), text: optionalText(3000) })).max(60),
  inclusions: z.array(text(300)).max(40),
  exclusions: z.array(text(300)).max(40),
  notes: z.array(z.object({ heading: text(100), text: text(1000) })).max(20).default([]),
  /** Off: the page takes queries only (no "Book now"). */
  onlineBooking: z.boolean().default(true),
  /** None is allowed: the website then shows "Price on request". */
  prices: onePerCab(z.object({ vehicle: cabKey, price: money })),
  /** The order of "Choose your cab" on the page, by cab key (18 Dec 2026); empty = cheapest first. */
  cabOrder: z.array(cabKey).max(50).default([]),
  sortOrder,
});
export type TaxiPackageInput = z.output<typeof taxiPackageSchema>;

export const packageSlugSchema = z.object({ slug });

/** How a cab page opens the booking box; null = the normal box (or its route, if the page has one). */
export const bookingBoxSchema = z
  .object({
    tab: z.enum(SERVICES),
    dir: z.enum(["from", "to"]).optional(),
    from: optionalText(100).optional(),
    to: optionalText(100).optional(),
    city: optionalText(100).optional(),
  })
  .nullable();

const version = z.string().min(1, "Missing version. Reload the page and try again.");
export const createItemSchema = z.object({ item: z.unknown() });
export const saveItemSchema = z.object({ item: z.unknown(), version });
export const saveRecordSchema = z.object({ content: z.unknown(), version });
export const savePackageSchema = z.object({ package: z.unknown(), version });
export const createPackageSchema = z.object({ package: z.unknown() });
export const packageStatusSchema = z.object({ status: z.enum(PACKAGE_STATUS_LIST) });
export const saveBookingBoxSchema = z.object({ bookingBox: z.unknown(), version });

export { issueFields };
