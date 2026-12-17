"use client";

/**
 * The attractions one itinerary day visits (client decisions, 16 Dec 2026), on tours and on each
 * experience package's days: picked from Admin → Attractions, any destination's. The page shows
 * them under "Attractions on this day", linked to their pages, in the order picked; a draft
 * stays off the page until it is published. Stores the attractions' slugs at `path`.
 */
import { ADMIN_PATHS } from "@/config/admin";
import { ChipPicker } from "@/features/admin-shell/components/chip-picker";
import type { Path } from "@/features/admin-shell/components/form-kit";

/** An attraction the picker offers (Admin → Attractions), with its destination's name. */
export type AttractionChoice = { slug: string; name: string; destination: string; draft: boolean };

export function AttractionPicker({ path, attractions, kind }: { path: Path; attractions: readonly AttractionChoice[]; kind: "tour" | "experience" }) {
  return (
    <ChipPicker
      path={path}
      label="Attractions on this day"
      noun="attraction"
      choices={attractions.map((a) => ({ slug: a.slug, name: a.name, detail: a.destination, draft: a.draft }))}
      chipNote={(c) => (c.draft ? "draft: not on the page until published" : "")}
      placeholder="Find an attraction, e.g. Nohkalikai Falls"
      emptyText="No attraction picked for this day."
      missingNote="deleted: comes off when you save"
      add={{ href: `${ADMIN_PATHS.attractions}new/`, label: "Add an attraction" }}
      hint={`Linked on the page under “Attractions on this day”, in this order, and this ${kind} shows on each one's page. Not in the list? Add it, then reload this page.`}
    />
  );
}
