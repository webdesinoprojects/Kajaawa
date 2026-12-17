"use client";

/**
 * The hotels at one stop of a tour package (16 Dec 2026): picked from Admin → Hotels instead of
 * typed. Type a few letters to find a hotel; the stop's own place's hotels come first. Picked
 * hotels show as chips, in the order picked (the order on the page); a cross removes one.
 * Stores the hotels' slugs at `path`.
 */
import { ADMIN_PATHS } from "@/config/admin";
import { ChipPicker } from "@/features/admin-shell/components/chip-picker";
import type { Path } from "@/features/admin-shell/components/form-kit";

/** A hotel the picker offers (Admin → Hotels). */
export type HotelChoice = { slug: string; name: string; place: string; draft: boolean; photos: boolean };

const norm = (s: string) => s.trim().toLowerCase();

export function HotelPicker({ path, place, hotels }: { path: Path; place: string; hotels: readonly HotelChoice[] }) {
  const here = norm(place);
  const bySlug = new Map(hotels.map((h) => [h.slug, h]));
  return (
    <ChipPicker
      path={path}
      label="Hotels"
      noun="hotel"
      choices={hotels.map((h) => ({ slug: h.slug, name: h.name, detail: h.place, draft: h.draft }))}
      // This stop's place first, then the rest; each A–Z (the list comes sorted).
      first={here ? (c) => norm(c.detail) === here : undefined}
      showDetail={(c) => norm(c.detail) !== here}
      chipNote={(c) => (c.draft ? "draft: shown as its name" : !bySlug.get(c.slug)?.photos ? "no photos yet" : "")}
      placeholder={place ? `Find a hotel, e.g. one in ${place}` : "Find a hotel by name or place"}
      emptyText="No hotel picked yet."
      missingNote="not on Admin → Hotels"
      add={{ href: `${ADMIN_PATHS.hotels}new/`, label: "Add a hotel to the list" }}
      hint="In the order picked, which is the order on the page. Not in the list? Add it, then reload this page."
    />
  );
}
