/**
 * What the admin sends when it saves cab fares, taxi packages, the booking settings
 * or the terms. Safe for the browser. Checks that need the database (does the cab
 * exist, is the city in Cab inventory…) are in the services.
 */
import { addedSectionsSchema } from "@/content/sections/schema";
import { z } from "zod";
import { GALLERY_PHOTO_ADDRESS, GALLERY_PHOTO_MESSAGE } from "@/ui/upload-photos";
import { MAX_DAY_GROUPS, MAX_GROUP_START } from "./round-days";
import { rowDestinationsSchema, SERVICES } from "@/content/cab-booking/schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const FARE_KINDS = ["vehicles", "routes", "transfers", "hourly"] as const;
export type FareKind = (typeof FARE_KINDS)[number];

export const PACKAGE_STATUS_LIST = ["published", "draft"] as const;
export type PackageStatus = (typeof PACKAGE_STATUS_LIST)[number];

const text = (max: number) => z.string().trim().min(1, "Required.").max(max, `At most ${max} characters.`);
/** A city or location picked from Cab inventory (null when cleared). */
const place = z.string({ error: "Pick a place." }).trim().min(1, "Pick a place.").max(100);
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
  // No extra charges here: they are per city (Admin → Cab inventory, 25 Dec 2026).
  shape: z.enum(["hatch", "sedan", "suv", "van"]),
  image: photo.nullable().optional(),
  /** false = hidden from the website; its fares are kept. */
  active: z.boolean().default(true),
  sortOrder,
});

export const routeSchema = z.object({
  from: place,
  to: place,
  distanceKm: whole(0, 5000),
  duration: optionalText(40),
  /** Its /cars/<slug>/ page, if any. */
  page: slug.nullable().optional(),
  /** The destinations whose Cabs page lists this route (17 Dec 2026). */
  destinations: rowDestinationsSchema,
  /** Round trips priced per day by trip length (25 Dec 2026, round-days.ts): the day each group starts from. Empty = same-day price + extra days. */
  roundDays: z.array(z.number({ error: "Enter a day." }).int("Whole days only.").min(1, "At least day 1.").max(MAX_GROUP_START, `At most day ${MAX_GROUP_START}.`)).max(MAX_DAY_GROUPS).default([]),
  /** Km included per day on round trips of 2 days or more (30 Dec 2026). Empty = there and back once. */
  kmPerDay: whole(1, 2000).nullable().optional(),
  fares: onePerCab(
    z.object({ vehicle: cabKey, oneWay: money, round: money.nullable().optional(), perExtraDay: charge.nullable().optional(), perDay: z.array(money.nullable()).nullable().optional() }),
  ).refine((f) => f.length, "Add at least one cab fare."),
  sortOrder,
})
  .superRefine((r, ctx) => {
    if (!r.roundDays.length) {
      // Left empty, a 3-day trip would cost the same as a same-day one without anyone noticing (26 Dec 2026).
      r.fares.forEach((f, at) => {
        if (f.round && (f.perExtraDay === null || f.perExtraDay === undefined)) ctx.addIssue({ code: "custom", path: ["fares", at, "perExtraDay"], message: "Enter what each extra day adds (0 = nothing)." });
        if (!f.round && f.perExtraDay) ctx.addIssue({ code: "custom", path: ["fares", at, "round"], message: "Enter the same-day price too." });
      });
      return;
    }
    if (r.roundDays.length < 2) ctx.addIssue({ code: "custom", path: ["roundDays"], message: "Add a price for trips of 2 days or more." });
    r.roundDays.forEach((d, i) => {
      if (i === 0 && d !== 1) ctx.addIssue({ code: "custom", path: ["roundDays", 0], message: "The first price is for coming back the same day." });
      if (i === 1 && d !== 2) ctx.addIssue({ code: "custom", path: ["roundDays", 1], message: "The second group starts from day 2." });
      if (i > 0 && d <= r.roundDays[i - 1]!) ctx.addIssue({ code: "custom", path: ["roundDays", i], message: `Must start after day ${r.roundDays[i - 1]}.` });
    });
    let any = false;
    r.fares.forEach((f, at) => {
      const prices = r.roundDays.map((_, i) => f.perDay?.[i] ?? null);
      if (prices.every((p) => p === null)) return;
      any = true;
      prices.forEach((p, i) => {
        if (p === null) ctx.addIssue({ code: "custom", path: ["fares", at, "perDay", i], message: "Enter a price, or empty this cab's whole row." });
      });
    });
    if (!any) ctx.addIssue({ code: "custom", path: ["roundDays"], message: "Enter the price per day for at least one cab, or untick Round trip." });
  })
  // Only one way of pricing is saved: day groups, or same day + extra days.
  .transform((r) => ({
    ...r,
    fares: r.fares.map(({ perDay, ...f }) => {
      const prices = r.roundDays.map((_, i) => perDay?.[i] ?? null).filter((p): p is number => p !== null);
      return r.roundDays.length ? { ...f, round: null, perExtraDay: null, perDay: prices } : { ...f, perDay: [] as number[] };
    }),
  }));

export const transferSchema = z.object({
  airport: place,
  area: place,
  distanceKm: whole(0, 5000),
  duration: optionalText(40),
  /** The destinations whose Cabs page lists this transfer (17 Dec 2026). */
  destinations: rowDestinationsSchema,
  fares: onePerCab(
    z.object({ vehicle: cabKey, pickup: money.nullable().optional(), drop: money.nullable().optional() }).refine((f) => f.pickup || f.drop, "Enter a pickup or a drop fare."),
  ).refine((f) => f.length, "Add at least one cab fare."),
  sortOrder,
});

export const MAX_HOURLY_PACKAGES = 12;

/** One city with all its hourly packages (26 Dec 2026; each package was its own entry before). */
export const hourlySchema = z.object({
  city: z.string({ error: "Choose a city." }).trim().min(1, "Choose a city.").max(100),
  /** The destinations whose Cabs page lists this city's packages. */
  destinations: rowDestinationsSchema,
  packages: z
    .array(
      z.object({
        /** A saved package's fixed short name (links and searches use it). None on a new one. */
        key: z.string().max(60).optional(),
        hours: whole(1, 72),
        km: whole(0, 2000),
        fares: onePerCab(z.object({ vehicle: cabKey, fare: money })).refine((f) => f.length, "Add at least one cab fare."),
      }),
    )
    .min(1, "Add at least one package.")
    .max(MAX_HOURLY_PACKAGES, `At most ${MAX_HOURLY_PACKAGES} packages.`)
    .superRefine((list, ctx) => {
      list.forEach((p, i) => {
        if (list.findIndex((o) => o.hours === p.hours && o.km === p.km) < i) ctx.addIssue({ code: "custom", path: [i, "km"], message: `${p.hours} hrs / ${p.km} km is already in the table.` });
      });
    }),
  sortOrder,
});

export const FARE_SCHEMAS = { vehicles: vehicleSchema, routes: routeSchema, transfers: transferSchema, hourly: hourlySchema } as const;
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
});

const terms = z.array(z.tuple([text(300), optionalText(2000)])).max(40);
const termSections = z.object({ inclusions: terms, exclusions: terms, cab: terms, cancellation: terms, luggage: terms, other: terms });
const notices = z.array(text(600)).max(20);
export const termsEditSchema = z.object({
  notices,
  // Edited here since 26 Dec 2026 (client request), still stored with the booking settings.
  dropNote: optionalText(600),
  sections: termSections,
  /** City id → the parts it has its own text for (28 Dec 2026). */
  cities: z.record(z.string().uuid(), z.object({ notices: notices.optional(), dropNote: optionalText(600).optional(), sections: termSections.partial().optional() })).default({}),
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
  start: place,
  end: text(100),
  places: z.array(text(100)).max(40),
  /** The destinations whose Cabs page lists this package (17 Dec 2026); the first is in its breadcrumb. */
  destinations: rowDestinationsSchema,
  cover: photo,
  gallery: z.array(photo).max(100, "At most 100 photos."),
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
  /** Sections staff added between the page's own (30 Dec 2026). */
  added: addedSectionsSchema,
  sortOrder,
});
export type TaxiPackageInput = z.output<typeof taxiPackageSchema>;

export const packageSlugSchema = z.object({ slug });

type CheckedPackage = { ok: true; package: TaxiPackageInput } | { ok: false; fields: Record<string, string> };
export function checkTaxiPackage(raw: unknown): CheckedPackage {
  const parsed = taxiPackageSchema.safeParse(raw);
  return parsed.success ? { ok: true, package: parsed.data } : { ok: false, fields: issueFields(parsed.error) };
}
/** The check for saving a draft package: it needs only a title (and, when added, an address); boxes still empty stay empty. */
export function checkTaxiPackageDraft(raw: unknown): CheckedPackage {
  const checked = checkDraft(taxiPackageSchema, raw, { always: ["title"] });
  return checked.ok ? { ok: true, package: checked.data } : { ok: false, fields: issueFields(checked.error) };
}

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
