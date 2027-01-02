"use client";

/**
 * The booking core: 01 package → 02 travellers, a live price summary,
 * and the selected package's details (itinerary, stays, what's in it).
 * "Book now" with a price opens the online booking drawer (paid in full through
 * Cashfree, BOOKING_AND_PAYMENT.md 7f); a group size that needs a quote opens the
 * enquiry popup with the selection filled in. The pick is shared (selection-store)
 * so the price ticket, the phone bar, the drawer and the popup show it.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ExperiencePackage, KidsAge, PriceOption } from "@/content/experiences/schema";
import { StayList } from "@/features/hotels/components/stay-list";
import type { PublicHotel } from "@/features/hotels/hotel-card.types";
import type { DayAttraction } from "@/features/attractions/day-attraction.types";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon, MinusIcon, PlusIcon } from "@/ui/icons";
import { CLOSED_LABEL, formatPrice as formatInr, plural } from "../format";
import { ItineraryTimeline } from "./itinerary-timeline";
import { bookOrEnquire, setPackageSelection, type PackageSelection } from "./selection-store";
import { useTicketSlot } from "./sticky-ticket";
import { ExperienceBooking } from "./experience-booking";
import { cabOf, travellersText, peopleTilesOf, perUnitMax, groupRange, freeKidsLine, fromPrice, initialSelection, quote, START_TRAVELLERS, type Selection } from "../pricing";

/**
 * How "Book now" takes payment (client decisions, 18 Dec 2026): each tour's own setting, an
 * advance of `advancePercent` online, or in full (null). `noun` names it in the booking drawer.
 */
export type BookingInfo = { advancePercent: number | null; noun: "tour" | "experience" };

type PackagePickerProps = {
  /** The experience's page address, sent to the booking API. */
  experienceSlug: string;
  experienceTitle: string;
  packages: ExperiencePackage[];
  /** The ages that count as a kid (Settings → Kids' ages); younger ones go free. */
  kidsAge?: KidsAge;
  booking?: BookingInfo;
  /** The tour is marked "Not available now": its packages can be read, not booked. */
  closed?: boolean;
  /** The hotels its stays pick (Admin → Hotels), by slug, for their cards and pop-ups. */
  hotels?: Record<string, PublicHotel>;
  /** The attractions its days pick whose pages are live, by slug, for "Attractions on this day". */
  attractions?: Record<string, DayAttraction>;
  /** The sections staff added after the packages and after the itinerary, already built. */
  afterPackages?: React.ReactNode;
  afterItinerary?: React.ReactNode;
};

export function PackagePicker({ experienceSlug, experienceTitle, packages, kidsAge, booking, closed = false, hotels = {}, attractions = {}, afterPackages, afterItinerary }: PackagePickerProps) {
  const uid = useId();
  const slot = useTicketSlot();
  // Kept here, so it stays open past a package without a group size.
  const [groupOpen, setGroupOpen] = useState(false);
  const [active, setActive] = useState(0);
  const pkg = packages[active] ?? packages[0];
  const [selection, setSelection] = useState<Selection>(() => initialSelection(pkg));
  // False until the visitor picks a package or changes travellers; until then the
  // ticket and the phone bar keep saying "Book now" (it scrolls to the packages).
  const [picked, setPicked] = useState(false);
  // False until the visitor chooses how many people: the ticket and the phone bar show the
  // package's lowest price, not the one for the starting 1 person (client request, 30 Dec 2026).
  const [peopleChosen, setPeopleChosen] = useState(false);
  // Only in the admin's live preview: the package changed under the visitor's pick (another way
  // of pricing), so the pick starts again. On the website the packages never change.
  const fresh = initialSelection(pkg);
  if (fresh.mode !== selection.mode) setSelection(fresh);
  const q = useMemo(() => quote(pkg, selection), [pkg, selection]);

  const choosePackage = (i: number) => {
    const next = packages[i];
    if (!next) return;
    setPicked(true);
    setActive(i);
    setSelection(initialSelection(next, q.travellers || START_TRAVELLERS));
  };
  const changeTravellers = (next: Selection) => {
    setPicked(true);
    setPeopleChosen(true);
    setSelection(next);
  };

  const message = [
    `Booking request: ${experienceTitle}`,
    `Package: ${pkg.name}`,
    `Travellers: ${selection.mode === "group" ? travellersText(q) : q.lines.map((l) => `${l.qty} × ${l.label}`).join(", ") || "—"}`,
    q.total != null ? `Quoted total: ${formatInr(q.total)}` : "Quote needed for this group size",
  ].join("\n");

  const lowest = fromPrice({ packages: [pkg] });
  const snapshot: PackageSelection = {
    packageName: pkg.name,
    total: q.total ?? null,
    bookable: pkg.onlineBooking && Boolean(q.total),
    compareAt: q.compareAt ?? null,
    from: !peopleChosen && lowest.price > 0 ? { ...lowest, varies: q.total !== lowest.price } : null,
    travellers: q.travellers ? travellersText(q) : "no travellers yet",
    message,
    packageId: pkg.id,
    selection,
  };
  const snapshotKey = JSON.stringify(snapshot);

  // Share the pick with the ticket, the phone bar and the enquiry popup.
  useEffect(() => {
    if (picked) setPackageSelection(JSON.parse(snapshotKey) as PackageSelection);
  }, [picked, snapshotKey]);
  useEffect(() => () => setPackageSelection(null), []);

  // "Book now" on a card: counts as a pick, and fills the form right away.
  const onBook = (e: React.MouseEvent) => {
    setPicked(true);
    setPackageSelection(snapshot);
    bookOrEnquire(e);
  };

  const kidsLine = freeKidsLine(kidsAge);
  const freeKids = kidsLine ? <p className="text-[0.9rem] text-moss">{kidsLine}</p> : null;
  const groupSize =
    !pkg.askGroupSize || (selection.mode === "per-unit" && pkg.priceOptions.length !== 1) ? null : (
      <>
        {selection.mode === "group" ? (
          <GroupStepper key={pkg.id} pkg={pkg} label={pkg.travellersLabel || "Travellers"} travellers={selection.travellers} onChange={(n) => changeTravellers({ mode: "group", travellers: n })} />
        ) : (
          // A flat price per person (the former tours): the experience's Group size look,
          // each tile showing the person price × people (client request, 19 Dec 2026).
          <PerPersonStepper
            key={pkg.id}
            option={pkg.priceOptions[0]!}
            max={perUnitMax(pkg)}
            tiles={peopleTilesOf(pkg)}
            label={pkg.travellersLabel || "Travellers"}
            travellers={selection.counts[pkg.priceOptions[0]!.id] ?? 0}
            onChange={(n) => changeTravellers({ mode: "per-unit", counts: { [pkg.priceOptions[0]!.id]: n } })}
          />
        )}
      </>
    );
  const groupTitle = pkg.groupSizeTitle || "Group size";

  return (
    <section id="packages" aria-labelledby="packages-title" className="scroll-mt-32 md:scroll-mt-36 bg-cloud py-12 md:py-16">
      <ExperienceBooking experienceSlug={experienceSlug} experienceTitle={experienceTitle} packages={packages} kidsAge={kidsAge} advancePercent={booking?.advancePercent ?? null} noun={booking?.noun ?? "experience"} />
      <div className="wrap flex flex-col gap-12">
        <h2 id="packages-title" data-motion="lines" className="font-display text-title font-bold tracking-[-0.03em]">
          Choose your package
        </h2>

        <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-10 lg:gap-y-10">
          {/* Steps */}
          <div id="packages-options" className="flex min-w-0 flex-col gap-10 lg:col-span-7">
            <Step n="01" title="Package type">
              {/* Phones: a swipe row (next card peeks in). Tablet up: a stacked list. */}
              <div className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
                {packages.map((p, i) => (
                  <PackageOption
                    key={p.id}
                    pkg={p}
                    name={`${uid}-pkg`}
                    checked={i === active}
                    onChange={() => choosePackage(i)}
                    bookHref="#enquiry"
                    bookOnline={pkg.onlineBooking && Boolean(q.total)}
                    onBook={onBook}
                    closed={closed}
                  />
                ))}
              </div>
            </Step>

            {/* No old "Tickets" counters anywhere (client request, 19 Dec 2026): a per-person package
                with several prices (adult / child…) has no step 02; its booking form asks the numbers.
                "Show Group size" off hides it for any package (client request, 19 Dec 2026). */}
            {groupSize ? (
              <div className={`flex flex-col gap-6 ${slot ? "lg:hidden" : ""}`}>
                <Step n="02" title={groupTitle}>
                  {groupSize}
                </Step>
                {freeKids}
              </div>
            ) : (
              freeKids
            )}
            {/* Desktop: under the price ticket on the right (client request, 28 Dec 2026). */}
            {groupSize && slot
              ? createPortal(
                  <GroupPanel title={groupTitle} chosen={peopleChosen ? travellersText(q) : "Choose"} open={groupOpen} onToggle={() => setGroupOpen((o) => !o)}>
                    {groupSize}
                    {freeKids}
                  </GroupPanel>,
                  slot,
                )
              : null}
          </div>

          {afterPackages ? <div className="min-w-0 empty:hidden lg:col-span-7">{afterPackages}</div> : null}

          {/* Details of the selected package. Re-keyed so it animates on change. */}
          <div id="itinerary" className="scroll-mt-32 md:scroll-mt-36 min-w-0 lg:col-span-7">
            <PackageDetails key={pkg.id} pkg={pkg} attractions={attractions} />
          </div>

          {afterItinerary ? <div className="min-w-0 empty:hidden lg:col-span-7">{afterItinerary}</div> : null}

          {/* Stays of the selected package: its own section (a tab in the sticky section bar). */}
          {pkg.hotels.length ? (
            <div id="stays" className="flex scroll-mt-32 min-w-0 flex-col gap-6 md:scroll-mt-36 lg:col-span-7">
              <h3 className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">Stays</h3>
              <StayList key={pkg.id} stays={pkg.hotels} hotels={hotels} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="mb-4 flex items-baseline gap-3">
        <span className="font-mono text-[0.8rem] text-mandarin tabular-nums">{n}</span>
        <span className="font-display text-[1.25rem] font-semibold tracking-[-0.01em]">{title}</span>
      </legend>
      {children}
    </fieldset>
  );
}

/** Group size under the desktop ticket: one line with the number chosen; a click opens and closes it (client request, 28 Dec 2026). */
function GroupPanel({ title, chosen, open, onToggle, children }: { title: string; chosen: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink/12 bg-cloud">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex shrink-0 cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-fog/60 focus-visible:-outline-offset-2"
      >
        <span className="min-w-0 font-display text-[1.1rem] font-semibold tracking-[-0.01em]">{title}</span>
        <span className="flex shrink-0 items-center gap-2.5 text-[0.92rem] text-moss">
          {chosen}
          <ChevronDownIcon className={`text-ink transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div id={id} hidden={!open} className="min-h-0 [scrollbar-width:thin] overflow-y-auto px-5 pb-3.5 motion-safe:animate-[fade-in_0.3s_var(--ease-out-expo)]">
        <div className="flex flex-col gap-2.5">{children}</div>
      </div>
    </div>
  );
}

type PackageOptionProps = {
  pkg: ExperiencePackage;
  name: string;
  checked: boolean;
  onChange: () => void;
  /** Where "Book now" goes (only the selected card shows it). */
  bookHref: string;
  onBook: (e: React.MouseEvent) => void;
  /** The pick has a price: "Book now" opens the online booking, not the enquiry popup. */
  bookOnline: boolean;
  closed: boolean;
};

function PackageOption({ pkg, name, checked, onChange, bookHref, onBook, bookOnline, closed }: PackageOptionProps) {
  const cab = cabOf(pkg);
  const cabPrice = pkg.priceOptions[0]?.price ?? 0;
  // The package's lowest price and what it covers (per person / group / cab), whatever the travellers chosen (client request, 29 Dec 2026); the
  // price ticket, the phone bar and Group size show the total for them.
  const lowest = fromPrice({ packages: [pkg] });
  const was = lowest.compareAt && lowest.compareAt > lowest.price ? lowest.compareAt : null;
  return (
    <label className="group relative flex w-[84%] shrink-0 cursor-pointer snap-start flex-col gap-3 rounded-2xl border border-ink/12 bg-fog p-5 transition-[background-color,border-color,color] duration-300 hover:border-ink/40 has-checked:border-ink has-checked:bg-ink has-checked:text-fog has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mandarin md:w-auto md:p-6">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {/* Tick + name on the left, the price on the right. */}
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-start gap-3">
          <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-ink/25 text-[0.8rem] text-transparent transition-colors group-has-checked:border-jade group-has-checked:bg-jade group-has-checked:text-river-deep">
            <CheckIcon />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            {pkg.tag ? <span className="label text-mandarin">{pkg.tag}</span> : null}
            <span className="font-display text-[1.05rem] leading-snug font-semibold md:text-[1.1rem]">{pkg.name}</span>
          </span>
        </span>
        {lowest.price > 0 ? (
          <span className="flex shrink-0 flex-col items-end text-right">
            {was ? <s className="font-mono text-[0.8rem] text-moss tabular-nums group-has-checked:text-fog/50">{formatInr(was)}</s> : null}
            {/* "From ₹5,000 per person": one line from tablet up; on a phone the unit goes under the price. */}
            <span className="flex flex-col items-end md:flex-row md:items-baseline md:gap-1.5">
              <span className="flex items-baseline gap-1.5">
                <span className="text-[0.85rem]">From</span>
                <span className="font-mono text-[1.15rem] leading-tight font-semibold tabular-nums md:text-[1.3rem]">{formatInr(lowest.price)}</span>
              </span>
              <span className="text-[0.85rem]">{lowest.unit}</span>
            </span>
            <span className="max-w-[7rem] text-[0.72rem] leading-snug text-moss group-has-checked:text-fog/60 md:max-w-none">Price may vary by group size</span>
          </span>
        ) : (
          <span className="shrink-0 text-right font-display text-[1rem] font-semibold">Price on request</span>
        )}
      </span>
      {cab ? (
        // Priced per cab (24 Dec 2026): what one cab costs and takes, with its photo.
        <span className="flex items-center gap-3">
          {pkg.cab?.photo?.src ? (
            <span className="relative aspect-[4/3] w-24 shrink-0 overflow-clip rounded-lg bg-white">
              <Image src={pkg.cab.photo.src} alt={pkg.cab.photo.alt} fill sizes="96px" className="object-cover" />
            </span>
          ) : null}
          <span className="flex min-w-0 flex-col">
            <span className="text-[0.95rem] font-medium">
              {cabPrice > 0 ? `${formatInr(cabPrice)} per cab · ` : ""}up to {plural(cab.seats, "person", "people")}
            </span>
            {pkg.cab?.models ? <span className="text-[0.85rem] text-moss group-has-checked:text-fog/70">{pkg.cab.models}</span> : null}
          </span>
        </span>
      ) : null}
      {pkg.summary ? <span className="text-[0.9rem] text-moss group-has-checked:text-fog/70">{pkg.summary}</span> : null}
      <span className="mt-auto flex flex-wrap items-end justify-between gap-3">
        <span className="flex flex-wrap gap-1.5">
          {pkg.chips.slice(0, 3).map((c) => (
            <span key={c} className="rounded-full bg-ink/6 px-2.5 py-1 text-[0.75rem] group-has-checked:bg-white/10">
              {c}
            </span>
          ))}
        </span>
        {checked && closed ? (
          <span className="shrink-0 rounded-full border border-fog/25 px-4 py-2 font-display font-semibold text-fog/75">{CLOSED_LABEL}</span>
        ) : checked ? (
          <a
            href={bookHref}
            {...(bookHref.startsWith("#") ? {} : { target: "_blank", rel: "noreferrer noopener" })}
            onClick={onBook}
            data-book-online={bookOnline ? "" : undefined}
            className="group/book inline-flex shrink-0 cursor-pointer items-center gap-3 rounded-full bg-mandarin py-1.5 pr-1.5 pl-5 font-display font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px"
          >
            {bookOnline ? "Book now" : "Send query"}
            <span className="grid size-8 place-items-center rounded-full bg-ink text-fog transition-transform duration-500 ease-out-expo group-hover/book:translate-x-1">
              <ArrowRightIcon />
            </span>
          </a>
        ) : null}
      </span>
    </label>
  );
}

/** The tiles under a group's counter: one per price row, or one per number of cabs (at most 6). */
function groupTiles(pkg: ExperiencePackage) {
  const cab = cabOf(pkg);
  if (!cab) return pkg.priceOptions.map((o) => ({ id: o.id, label: o.label, min: o.guests.min, max: o.guests.max, price: o.price }));
  const price = pkg.priceOptions[0]?.price ?? 0;
  return Array.from({ length: Math.min(cab.max, 6) }, (_, i) => {
    const min = i * cab.seats + 1;
    const max = (i + 1) * cab.seats;
    return { id: `cabs-${i + 1}`, label: `${min === max ? max : `${min}–${max}`} ${max === 1 ? "person" : "people"} · ${plural(i + 1, "cab", "cabs")}`, min, max, price: price * (i + 1) };
  });
}

function GroupStepper({ pkg, label, travellers, onChange }: { pkg: ExperiencePackage; label: string; travellers: number; onChange: (n: number) => void }) {
  const { min, max } = groupRange(pkg);
  const tiles = groupTiles(pkg);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-fog px-5">
        <Counter label={label} hint={`${min} – ${max} people`} value={travellers} min={min} max={max} onChange={onChange} />
      </div>
      {/* Said once, above: "/person" in each tile didn't fit (28 Dec 2026). */}
      {tiles.length > 1 && pkg.pricingMode === "per-person-by-size" ? <p className="-mb-1 text-[0.82rem] text-moss">Price per person, by group size</p> : null}
      {tiles.length > 1 ? (
        // Bracket scale: shows which price band the group falls into.
        <PriceRow chosen={tiles.findIndex((o) => travellers >= o.min && travellers <= o.max)}>
          {tiles.map((o) => {
            const on = travellers >= o.min && travellers <= o.max;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onChange(Math.max(o.min, Math.min(o.max, travellers)))}
                  aria-pressed={on}
                  className="flex w-full flex-col gap-0.5 rounded-xl border border-ink/12 px-2 py-2 text-left transition-colors hover:border-ink/40 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
                >
                  <span className="text-[0.78rem] whitespace-nowrap tabular-nums opacity-70">{o.label}</span>
                  <span className="font-mono text-[0.85rem] font-semibold whitespace-nowrap tabular-nums">{formatInr(o.price)}</span>
                </button>
              </li>
            );
          })}
        </PriceRow>
      ) : null}
    </div>
  );
}

/** Group size for a flat per-person price: a Travellers counter and tiles showing price × people. */
function PerPersonStepper({ option, max, tiles, label, travellers, onChange }: { option: PriceOption; max: number; tiles: number[]; label: string; travellers: number; onChange: (n: number) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-fog px-5">
        <Counter label={label} hint={max === 1 ? "1 person" : `1 – ${max} people`} value={travellers} min={1} max={max} onChange={onChange} />
      </div>
      {option.price > 0 && tiles.length ? (
        <PriceRow chosen={tiles.indexOf(travellers)}>
          {tiles.map((n) => (
            <li key={n}>
              <button
                type="button"
                onClick={() => onChange(n)}
                aria-pressed={n === travellers}
                className="flex w-full flex-col gap-0.5 rounded-xl border border-ink/12 px-2 py-2 text-left transition-colors hover:border-ink/40 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
              >
                <span className="text-[0.78rem] whitespace-nowrap tabular-nums opacity-70">{plural(n, "person", "people")}</span>
                <span className="font-mono text-[0.85rem] font-semibold whitespace-nowrap tabular-nums">{formatInr(option.price * n)}</span>
              </button>
            </li>
          ))}
        </PriceRow>
      ) : null}
    </div>
  );
}

/**
 * The group prices in one row that scrolls sideways when they don't all fit (client request,
 * 28 Dec 2026; they went onto new lines). Swipe on a phone; arrows at the ends for a mouse.
 * The chosen price is kept in sight. From four on, a phone cuts one off at the edge, so the row looks swipeable.
 */
function PriceRow({ chosen, children }: { /** Its place in the row; -1 = none. */ chosen: number; children: React.ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const measure = () => {
      const left = row.scrollLeft > 4;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    // Only the row moves, never the page. Runs again when the row gets its size (Group size opened).
    const show = () => {
      const tile = row.children[chosen];
      if (tile instanceof HTMLElement) row.scrollTo({ left: tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2 });
      measure();
    };
    const sizes = new ResizeObserver(show);
    sizes.observe(row);
    row.addEventListener("scroll", measure, { passive: true });
    return () => {
      sizes.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [chosen]);

  const arrow = (side: "left" | "right") =>
    more[side] ? (
      <button
        type="button"
        aria-label={side === "left" ? "Earlier prices" : "More prices"}
        onClick={() => ref.current?.scrollBy({ left: (side === "left" ? -0.8 : 0.8) * ref.current.clientWidth, behavior: "smooth" })}
        className={`absolute top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-ink/15 bg-white text-ink shadow-md transition-colors hover:bg-ink hover:text-fog pointer-coarse:hidden ${side === "left" ? "-left-2.5" : "-right-2.5"}`}
      >
        <ChevronDownIcon className={side === "left" ? "rotate-90" : "-rotate-90"} />
      </button>
    ) : null;

  return (
    <div className="relative min-w-0">
      <ol ref={ref} aria-label="Price by group size" className="relative scrollbar-none flex gap-2 overflow-x-auto overscroll-x-contain *:min-w-26 *:flex-[1_0_auto] max-lg:has-[>:nth-child(4)]:*:min-w-30">
        {children}
      </ol>
      {arrow("left")}
      {arrow("right")}
    </div>
  );
}

function Counter({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="flex flex-col">
        <span id={id} className="font-medium">
          {label}
        </span>
        {hint ? <span className="font-mono text-[0.75rem] text-moss tabular-nums">{hint}</span> : null}
      </span>
      <span className="flex items-center gap-3" role="group" aria-labelledby={id}>
        <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-10 place-items-center rounded-full border border-ink/20 text-lg transition-colors hover:border-ink hover:bg-ink hover:text-fog disabled:pointer-events-none disabled:opacity-30">
          <MinusIcon />
        </button>
        <output aria-live="polite" className="w-7 text-center font-mono text-[1.05rem] tabular-nums">
          {value}
        </output>
        <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-10 place-items-center rounded-full border border-ink/20 text-lg transition-colors hover:border-ink hover:bg-ink hover:text-fog disabled:pointer-events-none disabled:opacity-30">
          <PlusIcon />
        </button>
      </span>
    </div>
  );
}

function PackageDetails({ pkg, attractions }: { pkg: ExperiencePackage; attractions: Record<string, DayAttraction> }) {
  return (
    <div className="flex flex-col gap-5 rounded-xl bg-fog p-5 motion-safe:animate-[fade-in_0.5s_var(--ease-out-expo)] md:p-6">
      <div className="flex flex-col gap-1 border-b border-ink/12 pb-4">
        <h3 className="font-display text-[1.6rem] leading-tight font-bold tracking-[-0.02em]">Itinerary</h3>
        <p className="text-[0.95rem] text-moss">{pkg.name}</p>
      </div>
      <ItineraryTimeline days={pkg.itinerary} attractions={attractions} />
    </div>
  );
}
