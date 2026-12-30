/**
 * Cab booking catalogue: cab types, outstation routes, airport transfers, hourly
 * slabs, sightseeing packages, service areas, terms and settings. Mirrors what
 * the old WordPress plugin managed; later the admin dashboard edits the same shape.
 */
import { addedSectionsSchema } from "@/content/sections/schema";
import { z } from "zod";

export const SERVICES = ["outstation", "sightseeing", "airport", "hourly"] as const;
export type Service = (typeof SERVICES)[number];

const vehicle = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** What customers see, e.g. "Dzire / Similar". */
  name: z.string().min(1),
  category: z.string(),
  seats: z.number().int().positive(),
  ac: z.boolean(),
  /* The four charges are the pickup city's (`cityCharges`, 25 Dec 2026): 0 on the cab type itself, filled in on each quote. */
  /** ₹ per km beyond the included km. */
  extraKm: z.number().int().nonnegative(),
  /** ₹ per hour beyond an hourly package. */
  extraHour: z.number().int().nonnegative(),
  /** ₹ per hour of waiting (outstation). */
  waiting: z.number().int().nonnegative(),
  /** Default charge for each extra day a round-trip cab stays. */
  perExtraDay: z.number().int().nonnegative(),
  /** Which outline we draw until real cab photos exist. */
  shape: z.enum(["hatch", "sedan", "suv", "van"]),
  image: z.string().optional(),
  order: z.number().int(),
});
export type Vehicle = z.infer<typeof vehicle>;

/**
 * The destinations (by address) whose Cabs page lists a price row, ticked on the row like a tour
 * ticks its destinations (decided 17 Dec 2026). Before then a destination's "places" picked the
 * rows that start or end there. Cleaned on every save in the admin (a deleted destination's tick
 * is dropped).
 */
export const rowDestinationsSchema = z.array(z.string().regex(/^[a-z0-9-]+$/)).max(50).default([]);

const route = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  from: z.string().min(1),
  to: z.string().min(1),
  distanceKm: z.number().int().nonnegative(),
  duration: z.string(),
  /** Per cab: one-way fare and same-day round-trip fare (absent = one way only). */
  fares: z.array(z.object({ vehicle: z.string(), oneWay: z.number().int().positive(), round: z.number().int().positive().optional(), perExtraDay: z.number().int().optional(), perDay: z.array(z.number().int().positive()).optional() })),
  /** Round trips priced per day by trip length: the day each group starts from (round-days.ts); empty = same-day price + extra days. */
  roundDays: z.array(z.number().int().positive()).default([]),
  /** Km included per day on a round trip of 2 days or more (30 Dec 2026); absent = there and back once. */
  kmPerDay: z.number().int().positive().optional(),
  /** Its existing /cars/<page>/ article, if any. */
  page: z.string().optional(),
  /** The destinations whose Cabs page lists this route (see `rowDestinationsSchema`). */
  destinations: rowDestinationsSchema,
});
export type Route = z.infer<typeof route>;

const transfer = z.object({
  id: z.string(),
  airport: z.string().min(1),
  area: z.string().min(1),
  distanceKm: z.number().int().nonnegative(),
  duration: z.string(),
  /** Per cab: fare for pickup from the airport and for drop to it (absent = not offered). */
  fares: z.array(z.object({ vehicle: z.string(), pickup: z.number().int().positive().optional(), drop: z.number().int().positive().optional() })),
  /** The destinations whose Cabs page lists this transfer (see `rowDestinationsSchema`). */
  destinations: rowDestinationsSchema,
});
export type Transfer = z.infer<typeof transfer>;

const hourly = z.object({
  id: z.string(),
  /** The one city it is offered in, with its own prices (client request, 25 Dec 2026). */
  city: z.string().min(1),
  /** The destinations whose Cabs page lists this package (see `rowDestinationsSchema`). */
  destinations: rowDestinationsSchema,
  hours: z.number().int().positive(),
  km: z.number().int().nonnegative(),
  fares: z.array(z.object({ vehicle: z.string(), fare: z.number().int().positive() })),
});
export type HourlySlab = z.infer<typeof hourly>;

const pkg = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  /** The page's description for Google and link previews (its "Search engines" section; 19 Dec 2026). */
  excerpt: z.string(),
  /** The rest of its "Search engines" section: the page title and the share photo. Empty = automatic. */
  seo: z.object({ title: z.string().optional(), image: z.string().nullish() }).default({}),
  about: z.array(z.string()),
  days: z.number().int().positive(),
  nights: z.number().int().nonnegative(),
  start: z.string(),
  end: z.string(),
  places: z.array(z.string()),
  /**
   * The destinations whose Cabs page lists this package (see `rowDestinationsSchema`; decided
   * 17 Dec 2026). The first published one is also in its breadcrumb: Home > Destinations >
   * Delhi > Cabs > this; none: Home > Taxi packages > this (26 Dec 2026; it had a field of its
   * own). The place it is listed under is not stored: it is the city of `start`.
   */
  destinations: rowDestinationsSchema,
  cover: z.string(),
  gallery: z.array(z.string()),
  itinerary: z.array(z.object({ title: z.string(), text: z.string() })),
  inclusions: z.array(z.string()),
  exclusions: z.array(z.string()),
  /** "Please note": a bold subheading ("Cabs") and a short note under it. */
  notes: z.array(z.object({ heading: z.string(), text: z.string() })).default([]),
  /** Off: the page takes enquiries only (no "Book now"); for custom packages quoted by hand. */
  onlineBooking: z.boolean().default(true),
  /**
   * The order of "Choose your cab", by cab key (client request, 18 Dec 2026). Cabs not in it
   * come after, cheapest first; empty = cheapest first, as before.
   */
  cabOrder: z.array(z.string()).default([]),
  /** Sections staff added between the page's own (30 Dec 2026); their places: features/cab-booking/package-slots.ts. */
  added: addedSectionsSchema,
  /** Price per cab for the whole trip. */
  prices: z.array(z.object({ vehicle: z.string(), price: z.number().int().positive() })),
});
export type TaxiPackage = z.infer<typeof pkg>;

const item = z.tuple([z.string(), z.string()]);
export const POLICY_TABS = ["inclusions", "exclusions", "cab", "cancellation", "luggage", "other"] as const;
export type PolicyTab = (typeof POLICY_TABS)[number];

/** How the booking box opens on a /cars/<slug>/ page that is not an outstation route (airport, hourly…). */
export const pagePrefillSchema = z.object({
  tab: z.enum(SERVICES),
  dir: z.enum(["from", "to"]).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  city: z.string().optional(),
});

export const catalogSchema = z
  .object({
    settings: z.object({
      phone: z.string(),
      whatsapp: z.string().optional(),
      partPercent: z.number().int().min(1).max(100),
      packagePartPercent: z.number().int().min(1).max(100),
      holdMinutes: z.number().int().positive(),
      minLeadMinutes: z.number().int().nonnegative(),
      maxAdvanceDays: z.number().int().positive(),
      /** Pickups allowed online between start and end (24h clock) for the listed services. */
      serviceHours: z.object({ start: z.number().int().min(0).max(24), end: z.number().int().min(0).max(24), services: z.array(z.enum(SERVICES)) }),
      defaultPickupHour: z.number().int().min(0).max(23),
      freeCancelHours: z.number().int().nonnegative(),
      airportFreeWait: z.number().int().nonnegative(),
      dropNote: z.string(),
    }),
    // May be empty: the client enters its own cab types in the admin (22 Dec 2026).
    vehicles: z.array(vehicle),
    routes: z.array(route),
    transfers: z.array(transfer),
    hourly: z.array(hourly),
    packages: z.array(pkg),
    areas: z.array(z.object({ name: z.string(), cities: z.array(z.string()), stock: z.record(z.string(), z.number().int().nonnegative()) })),
    /** How the booking box opens on a /cars/<slug>/ page that is not an outstation route (airport, hourly…). */
    pagePrefill: z.record(z.string(), pagePrefillSchema).default({}),
    terms: z.object({
      notices: z.array(z.string()),
      sections: z.object({
        inclusions: z.array(item),
        exclusions: z.array(item),
        cab: z.array(item),
        cancellation: z.array(item),
        luggage: z.array(item),
        other: z.array(item),
      }),
      /** A city's own text for single parts, by Cab inventory city id (28 Dec 2026, cab-terms.ts). Missing part = the common one. */
      cities: z
        .record(
          z.string(),
          z.object({
            notices: z.array(z.string()).optional(),
            dropNote: z.string().optional(),
            sections: z
              .object({ inclusions: z.array(item), exclusions: z.array(item), cab: z.array(item), cancellation: z.array(item), luggage: z.array(item), other: z.array(item) })
              .partial()
              .optional(),
          }),
        )
        .default({}),
    }),
  })
  .superRefine((d, ctx) => {
    const ids = new Set(d.vehicles.map((v) => v.id));
    const check = (v: string, where: string) => {
      if (!ids.has(v)) ctx.addIssue({ code: "custom", message: `${where} uses unknown cab "${v}"` });
    };
    d.routes.forEach((r) => r.fares.forEach((f) => check(f.vehicle, `Route ${r.id}`)));
    d.transfers.forEach((t) => t.fares.forEach((f) => check(f.vehicle, `Transfer ${t.id}`)));
    d.hourly.forEach((h) => h.fares.forEach((f) => check(f.vehicle, `Hourly ${h.id}`)));
    d.packages.forEach((p) => p.prices.forEach((f) => check(f.vehicle, `Package ${p.slug}`)));
  });
/** What the website uses. `areas` (the old service areas) is only in the file, for the import script. */
export type CabCatalog = Omit<z.infer<typeof catalogSchema>, "areas"> & {
  /** Every Cab inventory city with its locations, and its extra charges by cab key (none = no extra charges). */
  cityCharges: { id: string; name: string; locations?: { name: string }[]; charges: Record<string, CabCharges> }[];
};
/** What a cab costs beyond its fare, in rupees; 0 = not charged and not shown. */
export type CabCharges = Pick<Vehicle, "extraKm" | "extraHour" | "waiting">;
export type CabSettings = CabCatalog["settings"];

/* --------------------------------------------------------------- Database */

/**
 * In PostgreSQL the cab types, fares, packages and stock are their own tables.
 * The rest is kept as single records in `content_settings`, checked by these.
 */
export const CAB_FARE_SETTING_KEYS = { booking: "cabs.booking-settings", terms: "cabs.terms" } as const;

/** The booking rules. The phone and WhatsApp numbers come from the site settings. */
export const bookingSettingsSchema = catalogSchema.shape.settings
  .omit({ phone: true, whatsapp: true });

export const cabTermsSchema = catalogSchema.shape.terms;

/** A taxi package without its slug (a column) and prices (their own table). */
export const taxiPackageContentSchema = pkg.omit({ slug: true, prices: true });
