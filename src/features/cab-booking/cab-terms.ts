/**
 * Cab booking terms per city (client request, 28 Dec 2026). "All cities" holds the common terms; a
 * city can have its own text for single parts (the notices, one policy tab, the drop address note).
 * Its text replaces the common one for that part only; parts it doesn't have stay the common ones.
 * The trip's pickup city decides, as with the extra charges. Used by the website and the admin.
 */
import type { CabCatalog } from "@/content/cab-booking/schema";

export type CabTerms = CabCatalog["terms"];
export type CityTerms = CabTerms["cities"][string];

/** The policy tabs, in the order shown. */
export const TERM_GROUPS = [
  ["inclusions", "Inclusions"],
  ["exclusions", "Exclusions"],
  ["cab", "Cab details"],
  ["cancellation", "Cancellation policy"],
  ["luggage", "Luggage"],
  ["other", "Other"],
] as const satisfies readonly (readonly [keyof CabTerms["sections"], string])[];

/** Every part a city can have its own text for: where it is in the terms, and its name. */
export const TERM_PARTS: readonly { path: readonly string[]; label: string }[] = [
  { path: ["notices"], label: "Notices" },
  ...TERM_GROUPS.map(([group, label]) => ({ path: ["sections", group], label })),
  { path: ["dropNote"], label: "Drop address note" },
];

/** The terms a trip shows. An own part that was left empty stays empty: that city shows none. */
export function termsOfCity(terms: CabTerms, dropNote: string, cityId: string | undefined): Pick<CabTerms, "notices" | "sections"> & { dropNote: string } {
  const own = cityId ? terms.cities[cityId] : undefined;
  return {
    notices: own?.notices ?? terms.notices,
    sections: { ...terms.sections, ...own?.sections },
    dropNote: own?.dropNote ?? dropNote,
  };
}
