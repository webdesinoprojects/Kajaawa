/**
 * Price maths for a package selection — pure functions, shared by the picker
 * and (later) the server that turns a selection into a booking.
 */
import { CABS_DEFAULT_MAX, type Experience, type ExperienceCard, type ExperiencePackage, type KidsAge, type PriceOption } from "@/content/experiences/schema";

export type Selection =
  /** children: how many of the travellers are children (priced by "Children pay"; "per-person-by-size" only). */
  | { mode: "group"; travellers: number; children?: number }
  | { mode: "per-unit"; counts: Record<string, number> };

export type Quote = {
  travellers: number;
  /** null when no option covers the chosen group size (ask for a quote). */
  total: number | null;
  compareAt: number | null;
  lines: { label: string; qty: number; amount: number }[];
  /** Priced per cab: how many cabs this many people need. */
  cabs?: number;
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The cab a "Price per cab" package is priced by, or null for any other package. */
export function cabOf(pkg: ExperiencePackage): { seats: number; max: number } | null {
  if (pkg.pricingMode !== "per-cab") return null;
  return { seats: pkg.cab?.seats ?? 1, max: pkg.cab?.max ?? CABS_DEFAULT_MAX };
}

/** "5 people", and for a per-cab package "5 people · 2 cabs". */
export const travellersText = (q: Pick<Quote, "travellers" | "cabs">) =>
  [count(q.travellers, "person", "people"), q.cabs ? count(q.cabs, "cab", "cabs") : ""].filter(Boolean).join(" · ");

/** The default most travellers for a per-person package (each package can set its own, 19 Dec 2026). */
export const PER_UNIT_MAX = 15;

/** A per-person package's most travellers: its own number (Admin → Tours → package), else 15. */
export const perUnitMax = (pkg: Pick<ExperiencePackage, "maxTravellers">) => pkg.maxTravellers ?? PER_UNIT_MAX;

/** The standard "N people" price tiles of a per-person package's Group size step. */
export const DEFAULT_PEOPLE_TILES = [1, 2, 3, 4];

/** The tiles a per-person package shows: its own (sorted, none over its most travellers), else 1–4. */
export const peopleTilesOf = (pkg: Pick<ExperiencePackage, "peopleTiles" | "maxTravellers">) =>
  [...new Set(pkg.peopleTiles ?? DEFAULT_PEOPLE_TILES)].filter((n) => n <= perUnitMax(pkg)).sort((a, b) => a - b);

export function groupRange(pkg: ExperiencePackage) {
  const cab = cabOf(pkg);
  if (cab) return { min: 1, max: cab.seats * cab.max };
  return {
    min: Math.min(...pkg.priceOptions.map((o) => o.guests.min)),
    max: Math.max(...pkg.priceOptions.map((o) => o.guests.max)),
  };
}

export function optionFor(pkg: ExperiencePackage, travellers: number): PriceOption | undefined {
  // One cab price for any group that fits in the most cabs.
  if (cabOf(pkg)) return travellers >= 1 && travellers <= groupRange(pkg).max ? pkg.priceOptions[0] : undefined;
  return pkg.priceOptions.find((o) => travellers >= o.guests.min && travellers <= o.guests.max);
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** How many people every package starts priced for, until the visitor changes it (client decision, 25 Dec 2026; was 2). */
export const START_TRAVELLERS = 1;

/** A sensible starting selection for a package, keeping the traveller count when possible. */
export function initialSelection(pkg: ExperiencePackage, previousTravellers = START_TRAVELLERS): Selection {
  if (pkg.pricingMode === "per-unit") {
    const [first] = pkg.priceOptions;
    return { mode: "per-unit", counts: first ? { [first.id]: clamp(previousTravellers, 1, perUnitMax(pkg)) } : {} };
  }
  const { min, max } = groupRange(pkg);
  return { mode: "group", travellers: clamp(previousTravellers, min, max) };
}

export function quote(pkg: ExperiencePackage, selection: Selection): Quote {
  if (selection.mode === "group") {
    const option = optionFor(pkg, selection.travellers);
    if (!option) return { travellers: selection.travellers, total: null, compareAt: null, lines: [] };
    const cab = cabOf(pkg);
    if (cab) {
      const cabs = Math.ceil(selection.travellers / cab.seats);
      return {
        travellers: selection.travellers,
        cabs,
        total: option.price * cabs,
        compareAt: option.compareAt && option.compareAt > option.price ? option.compareAt * cabs : null,
        lines: [{ label: `${inr(option.price)} per cab`, qty: cabs, amount: option.price * cabs }],
      };
    }
    if (pkg.pricingMode === "per-person-by-size") {
      // Everyone (children too) picks the row; its price is each adult's, children pay by "Children pay".
      const people = selection.travellers;
      const children = Math.min(people, Math.max(0, selection.children ?? 0));
      const adults = people - children;
      const childPricing = pkg.childPricing ?? "adult";
      const childRate = childPricing === "free" ? 0 : childPricing === "own" ? (option.childPrice ?? option.price) : option.price;
      const lines =
        childPricing === "adult" || children === 0
          ? [{ label: `${inr(option.price)} per person`, qty: people, amount: option.price * people }]
          : [
              ...(adults ? [{ label: `${inr(option.price)} per traveller`, qty: adults, amount: option.price * adults }] : []),
              { label: childRate ? `${inr(childRate)} per child` : "child (free)", qty: children, amount: childRate * children },
            ];
      const total = lines.reduce((sum, l) => sum + l.amount, 0);
      // The "was" price only applies to the adults' (or everyone's) share.
      const payingAtRate = childPricing === "adult" ? people : adults;
      const compare = option.compareAt && option.compareAt > option.price ? total + (option.compareAt - option.price) * payingAtRate : null;
      return { travellers: people, total, compareAt: compare && compare > total ? compare : null, lines };
    }
    return {
      travellers: selection.travellers,
      total: option.price,
      compareAt: option.compareAt && option.compareAt > option.price ? option.compareAt : null,
      lines: [{ label: `Group rate · ${option.label}`, qty: 1, amount: option.price }],
    };
  }

  const lines = pkg.priceOptions
    .map((o) => ({ option: o, qty: selection.counts[o.id] ?? 0 }))
    .filter((l) => l.qty > 0);
  const total = lines.reduce((sum, l) => sum + l.qty * l.option.price, 0);
  const compare = lines.reduce((sum, l) => sum + l.qty * (l.option.compareAt ?? l.option.price), 0);
  return {
    travellers: lines.reduce((sum, l) => sum + l.qty * l.option.guests.min, 0),
    total: lines.length ? total : null,
    compareAt: compare > total ? compare : null,
    lines: lines.map((l) => ({ label: l.option.label, qty: l.qty, amount: l.qty * l.option.price })),
  };
}

/* ------------------------------------------------------- Adults and children */

/**
 * The prices the booking form's Adults and Children boxes use in a per-person package:
 * the options set to Adult / Child in the admin, else the ones whose label says so. No
 * adult price: the first option. No child price: children pay the adult price.
 */
export function guestOptions(pkg: ExperiencePackage): { adult: PriceOption; child: PriceOption } {
  const find = (who: "adult" | "child", words: RegExp) => pkg.priceOptions.find((o) => o.who === who) ?? pkg.priceOptions.find((o) => !o.who && words.test(o.label));
  const adult = find("adult", /adult/i) ?? pkg.priceOptions[0]!;
  const child = find("child", /child|kid/i) ?? adult;
  return { adult, child };
}

/**
 * The prices a "From" price may use: those with an amount, leaving out a per-person package's
 * child price. "From ₹1,500 per person" misleads when an adult pays ₹2,500 (24 Dec 2026).
 */
export function fromOptions(pkg: ExperiencePackage): PriceOption[] {
  const { adult, child } = guestOptions(pkg);
  return pkg.priceOptions.filter((o) => o.price > 0 && (pkg.pricingMode !== "per-unit" || o.id !== child.id || child.id === adult.id));
}

/** The selection for this many adults and children: a group size, or a count per price. */
export function guestSelection(pkg: ExperiencePackage, adults: number, children: number): Selection {
  if (pkg.pricingMode !== "per-unit") return { mode: "group", travellers: adults + children, children };
  const { adult, child } = guestOptions(pkg);
  const counts: Record<string, number> = { [adult.id]: adults };
  counts[child.id] = (counts[child.id] ?? 0) + children;
  return { mode: "per-unit", counts };
}

/** Adults and children in a selection made on the page (to fill in the booking form). */
export function guestsOf(pkg: ExperiencePackage, selection: Selection): { adults: number; children: number } {
  if (selection.mode === "group") {
    const children = Math.min(selection.travellers, selection.children ?? 0);
    return { adults: selection.travellers - children, children };
  }
  const { adult, child } = guestOptions(pkg);
  const children = child.id === adult.id ? 0 : (selection.counts[child.id] ?? 0);
  const adults = pkg.priceOptions.reduce((sum, o) => (o.id === child.id && child.id !== adult.id ? sum : sum + (selection.counts[o.id] ?? 0) * o.guests.min), 0);
  return { adults, children };
}

export type GuestRow = { key: "adults" | "children"; label: string; min: number; max: number };

/**
 * The booking form's two rows, Travellers (the adults; the client's word, 28 Dec 2026) and Kids (25 Dec 2026): the ages from the
 * tour's Settings → Kids' ages, the most of each from the package. `total` is the most people
 * together, for a package whose limit is the whole group (null: each row has its own).
 */
export function guestRows(pkg: ExperiencePackage, kids: KidsAge = {}): { rows: GuestRow[]; total: number | null } {
  const perPerson = pkg.pricingMode === "per-unit";
  const most = perPerson ? perUnitMax(pkg) : groupRange(pkg).max;
  const from = kids.from ?? 0;
  const ages = kids.to !== undefined ? ` (age ${from === kids.to ? from : `${from}–${kids.to}`})` : from ? ` (age ${from}+)` : "";
  return {
    rows: [
      { key: "adults", label: `Travellers${kids.to !== undefined ? ` (age ${kids.to + 1}+)` : ""}`, min: 1, max: most },
      { key: "children", label: `Kids${ages}`, min: 0, max: perPerson ? most : most - 1 },
    ],
    total: perPerson ? null : most,
  };
}

/** "Kids up to age 5 go free.", for a tour whose kids pay from an age; null when every kid pays. */
export function freeKidsLine(kids: KidsAge | undefined): string | null {
  if (!kids?.from) return null;
  return kids.from === 1 ? "Babies under 1 go free." : `Kids up to age ${kids.from - 1} go free.`;
}

/**
 * What's wrong with this many travellers for the package, or null. Group packages: the
 * total must fit one of its group sizes. Per-person: up to its most travellers of each.
 */
export function guestProblem(pkg: ExperiencePackage, adults: number, children: number): { field: "adults" | "children"; message: string } | null {
  if (pkg.pricingMode !== "per-unit") {
    const { min, max } = groupRange(pkg);
    const people = adults + children;
    const cab = cabOf(pkg);
    if (cab && people > max) return { field: "adults", message: `Up to ${count(cab.max, "cab", "cabs")} (${count(max, "person", "people")}) online. For a bigger group, please send us an enquiry.` };
    if (people < min) return { field: "adults", message: `This package is for at least ${min} people.` };
    if (people > max || !optionFor(pkg, people)?.price) return { field: "adults", message: `For ${people} people we send a quote. Please send us an enquiry.` };
    return null;
  }
  const max = perUnitMax(pkg);
  if (adults > max) return { field: "adults", message: `Up to ${max} travellers online. For a bigger group, please call us.` };
  if (children > max) return { field: "children", message: `Up to ${max} children online. For a bigger group, please call us.` };
  return null;
}

/* ------------------------------------------------------- Cards and "from" price */

export type FromPrice = { price: number; compareAt?: number; unit: "per person" | "per group" | "per cab" };

/** Cheapest price across every package and option, with its "was" price and what it covers. */
export function fromPrice(experience: Pick<Experience, "packages">): FromPrice {
  let best: FromPrice | null = null;
  for (const pkg of experience.packages) {
    for (const option of fromOptions(pkg)) {
      if (best && option.price >= best.price) continue;
      const unit = pkg.pricingMode === "per-cab" ? "per cab" : pkg.pricingMode !== "group" || option.guests.max === 1 ? "per person" : "per group";
      best = { price: option.price, compareAt: option.compareAt, unit };
    }
  }
  return best ?? { price: 0, unit: "per group" };
}

/** What a listing card shows for one experience. */
export function toCard(experience: Experience): ExperienceCard {
  const { price, compareAt, unit } = fromPrice(experience);
  return {
    slug: experience.slug,
    title: experience.title,
    location: experience.location,
    duration: experience.duration,
    rating: experience.rating,
    image: experience.gallery[0]!,
    fromPrice: price,
    fromUnit: unit,
    compareAt,
  };
}
