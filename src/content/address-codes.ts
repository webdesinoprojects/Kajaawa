/**
 * Codes at the end of NEW page addresses (client's address style, 21 Dec 2026):
 *
 *   /destinations/delhi-d101/   /tours/old-delhi-food-walk-t101/
 *   /attractions/red-fort-a101/ /taxi-packages/5-days-delhi-tp101/
 *
 * Staff write the name part (filled in from the title, editable); the code is added on the first
 * save from a counter per kind (`address_codes` table, src/server/content/address-code.ts), which
 * only goes up, so a number is never reused. Pages that existed before keep their addresses
 * without a code (old WordPress addresses rank on Google). Cab route pages, blog posts and plain
 * pages get no code (decided 21 Dec 2026). Free of server imports: the admin editors use it too.
 */

export const ADDRESS_CODE_LETTERS = {
  destination: "d",
  tour: "t",
  attraction: "a",
  taxiPackage: "tp",
  image: "i",
} as const;

export type AddressCodeKind = keyof typeof ADDRESS_CODE_LETTERS;

/** Every address is at most 120 characters (the slug columns); this leaves room for "-tp99999". */
export const ADDRESS_NAME_MAX = 110;

/** "Old Delhi Food Walk!" → "old-delhi-food-walk": small letters, numbers and dashes. */
export function addressNameFromTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, ADDRESS_NAME_MAX)
    .replace(/-+$/, "");
}

/** "old-delhi-food-walk" + tour 101 → "old-delhi-food-walk-t101". */
export const withAddressCode = (name: string, kind: AddressCodeKind, number: number) => `${name}-${ADDRESS_CODE_LETTERS[kind]}${number}`;

/** A name part the admin accepts: small letters, numbers, single dashes, not too long. Null when fine. */
export function addressNameProblem(name: string): string | null {
  if (!name) return "Write the address, e.g. from the title.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return "Small letters, numbers and single dashes only, with no dash at either end.";
  if (name.length > ADDRESS_NAME_MAX) return `At most ${ADDRESS_NAME_MAX} characters.`;
  return null;
}

/** True when `slug` carries its kind's code ("delhi-d101" for a destination): a page made in the new address style. */
export const hasAddressCode = (slug: string, kind: AddressCodeKind) => new RegExp(`-${ADDRESS_CODE_LETTERS[kind]}\\d+$`).test(slug);
