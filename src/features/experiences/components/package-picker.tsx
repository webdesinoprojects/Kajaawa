"use client";

/**
 * The booking core: 01 package → 02 travellers, a live price summary,
 * and the selected package's details (itinerary, stays, what's in it).
 * "Book now" with a price opens the online booking drawer (paid in full through
 * Cashfree, BOOKING_AND_PAYMENT.md 7f); a group size that needs a quote opens the
 * enquiry popup with the selection filled in. The pick is shared (selection-store)
 * so the price ticket, the phone bar, the drawer and the popup show it.
 */
import * as Tabs from "@radix-ui/react-tabs";
import { useEffect, useId, useMemo, useState } from "react";
import type { ExperiencePackage, PriceOption } from "@/content/experiences/schema";
import { StayList } from "@/features/hotels/components/stay-list";
import type { PublicHotel } from "@/features/hotels/hotel-card.types";
import type { DayAttraction } from "@/features/attractions/day-attraction.types";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowRightIcon, CheckIcon, MinusIcon, PlusIcon } from "@/ui/icons";
import { formatPrice as formatInr, plural } from "../format";
import { ItineraryTimeline } from "./itinerary-timeline";
import { bookOrEnquire, setPackageSelection, type PackageSelection } from "./selection-store";
import { ExperienceBooking } from "./experience-booking";
import { cabOf, travellersText, peopleTilesOf, perUnitMax, groupRange, initialSelection, quote, type Quote, type Selection } from "../pricing";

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
  booking?: BookingInfo;
  /** The hotels its stays pick (Admin → Hotels), by slug, for their cards and pop-ups. */
  hotels?: Record<string, PublicHotel>;
  /** The attractions its days pick whose pages are live, by slug, for "Attractions on this day". */
  attractions?: Record<string, DayAttraction>;
};

export function PackagePicker({ experienceSlug, experienceTitle, packages, booking, hotels = {}, attractions = {} }: PackagePickerProps) {
  const uid = useId();
  const [active, setActive] = useState(0);
  const pkg = packages[active] ?? packages[0];
  const [selection, setSelection] = useState<Selection>(() => initialSelection(pkg));
  // False until the visitor picks a package or changes travellers; until then the
  // ticket and the phone bar keep saying "Book now" (it scrolls to the packages).
  const [picked, setPicked] = useState(false);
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
    setSelection(initialSelection(next, q.travellers || 2));
  };
  const changeTravellers = (next: Selection) => {
    setPicked(true);
    setSelection(next);
  };

  const message = [
    `Booking request: ${experienceTitle}`,
    `Package: ${pkg.name}`,
    `Travellers: ${selection.mode === "group" ? travellersText(q) : q.lines.map((l) => `${l.qty} × ${l.label}`).join(", ") || "—"}`,
    q.total != null ? `Quoted total: ${formatInr(q.total)}` : "Quote needed for this group size",
  ].join("\n");

  const snapshot: PackageSelection = {
    packageName: pkg.name,
    total: q.total ?? null,
    bookable: pkg.onlineBooking && Boolean(q.total),
    compareAt: q.compareAt ?? null,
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

  return (
    <section id="packages" aria-labelledby="packages-title" className="scroll-mt-32 md:scroll-mt-36 bg-cloud py-12 md:py-16">
      <ExperienceBooking experienceSlug={experienceSlug} experienceTitle={experienceTitle} packages={packages} advancePercent={booking?.advancePercent ?? null} noun={booking?.noun ?? "experience"} />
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
                    // What the price ticket shows (or would show) with this package picked.
                    price={i === active ? q : quote(p, initialSelection(p, q.travellers || 2))}
                    onChange={() => choosePackage(i)}
                    bookHref="#enquiry"
                    bookOnline={pkg.onlineBooking && Boolean(q.total)}
                    onBook={onBook}
                  />
                ))}
              </div>
            </Step>

            {/* No old "Tickets" counters anywhere (client request, 19 Dec 2026): a per-person package
                with several prices (adult / child…) has no step 02; its booking form asks the numbers.
                "Show Group size" off hides it for any package (client request, 19 Dec 2026). */}
            {!pkg.askGroupSize || (selection.mode === "per-unit" && pkg.priceOptions.length !== 1) ? null : (
            <Step n="02" title={pkg.groupSizeTitle || "Group size"}>
              {selection.mode === "group" ? (
                <GroupStepper pkg={pkg} label={pkg.travellersLabel || "Travellers"} travellers={selection.travellers} onChange={(n) => changeTravellers({ mode: "group", travellers: n })} />
              ) : (
                // A flat price per person (the former tours): the experience's Group size look,
                // each tile showing the person price × people (client request, 19 Dec 2026).
                <PerPersonStepper
                  option={pkg.priceOptions[0]!}
                  max={perUnitMax(pkg)}
                  tiles={peopleTilesOf(pkg)}
                  label={pkg.travellersLabel || "Travellers"}
                  travellers={selection.counts[pkg.priceOptions[0]!.id] ?? 0}
                  onChange={(n) => changeTravellers({ mode: "per-unit", counts: { [pkg.priceOptions[0]!.id]: n } })}
                />
              )}
            </Step>
            )}
          </div>

          {/* Details of the selected package. Re-keyed so it animates on change. */}
          <div id="itinerary" className="scroll-mt-32 md:scroll-mt-36 min-w-0 lg:col-span-7">
            <PackageDetails key={pkg.id} pkg={pkg} attractions={attractions} />
          </div>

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

type PackageOptionProps = {
  pkg: ExperiencePackage;
  name: string;
  checked: boolean;
  /** Its total for the travellers chosen on the page, the same as the price ticket (client request, 24 Dec 2026; was "From <lowest price>"). */
  price: Quote;
  onChange: () => void;
  /** Where "Book now" goes (only the selected card shows it). */
  bookHref: string;
  onBook: (e: React.MouseEvent) => void;
  /** The pick has a price: "Book now" opens the online booking, not the enquiry popup. */
  bookOnline: boolean;
};

function PackageOption({ pkg, name, checked, price, onChange, bookHref, onBook, bookOnline }: PackageOptionProps) {
  const cab = cabOf(pkg);
  const cabPrice = pkg.priceOptions[0]?.price ?? 0;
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
        {price.total ? (
          <span className="flex shrink-0 flex-col items-end text-right">
            {price.compareAt ? <s className="font-mono text-[0.8rem] text-moss tabular-nums group-has-checked:text-fog/50">{formatInr(price.compareAt)}</s> : null}
            <span className="font-mono text-[1.15rem] leading-tight font-semibold tabular-nums md:text-[1.3rem]">{formatInr(price.total)}</span>
            <span className="text-[0.72rem] text-moss group-has-checked:text-fog/60">Total · {travellersText(price)}</span>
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
        {checked ? (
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
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-fog px-5">
        <Counter label={label} hint={`${min} – ${max} people`} value={travellers} min={min} max={max} onChange={onChange} />
      </div>
      {tiles.length > 1 ? (
        // Bracket scale: shows which price band the group falls into. Wraps on phones so no price is cut off.
        <ol aria-label="Price by group size" className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
          {tiles.map((o) => {
            const on = travellers >= o.min && travellers <= o.max;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onChange(Math.max(o.min, Math.min(o.max, travellers)))}
                  aria-pressed={on}
                  className="flex w-full flex-col gap-1 rounded-xl border border-ink/12 px-2 py-2.5 text-left transition-colors hover:border-ink/40 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
                >
                  <span className="font-mono text-[0.7rem] tabular-nums opacity-70">{o.label}</span>
                  <span className="font-mono text-[0.85rem] font-semibold whitespace-nowrap tabular-nums">{formatInr(o.price)}{pkg.pricingMode === "per-person-by-size" ? <span className="font-normal opacity-70"> /person</span> : null}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

/** Group size for a flat per-person price: a Travellers counter and tiles showing price × people. */
function PerPersonStepper({ option, max, tiles, label, travellers, onChange }: { option: PriceOption; max: number; tiles: number[]; label: string; travellers: number; onChange: (n: number) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-fog px-5">
        <Counter label={label} hint={max === 1 ? "1 person" : `1 – ${max} people`} value={travellers} min={1} max={max} onChange={onChange} />
      </div>
      {option.price > 0 && tiles.length ? (
        // Tiles wrap to a new row when a price would not fit (phones), so it is never cut off.
        <ol aria-label="Price by group size" className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
          {tiles.map((n) => (
            <li key={n}>
              <button
                type="button"
                onClick={() => onChange(n)}
                aria-pressed={n === travellers}
                className="flex w-full flex-col gap-1 rounded-xl border border-ink/12 px-2 py-2.5 text-left transition-colors hover:border-ink/40 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-fog"
              >
                <span className="font-mono text-[0.7rem] tabular-nums opacity-70">{plural(n, "person", "people")}</span>
                <span className="font-mono text-[0.85rem] font-semibold whitespace-nowrap tabular-nums">{formatInr(option.price * n)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function Counter({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-4">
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
  const tabs = [
    { id: "itinerary", label: "Itinerary" },
    { id: "glance", label: "At a glance" },
  ];
  return (
    <div className="flex flex-col gap-5 rounded-xl bg-fog p-5 motion-safe:animate-[fade-in_0.5s_var(--ease-out-expo)] md:p-6">
      <h3 className="font-display text-[1.2rem] leading-tight font-semibold tracking-[-0.01em]">{pkg.name}</h3>
      <Tabs.Root defaultValue="itinerary" className="flex flex-col gap-5">
        <Tabs.List aria-label="Package details" className="flex gap-6 border-b border-ink/12">
          {tabs.map((t) => (
            <Tabs.Trigger
              key={t.id}
              value={t.id}
              className="relative -mb-px pb-3 font-display text-[0.98rem] font-medium text-moss transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-ink after:transition-transform after:duration-500 after:ease-out-expo hover:text-ink data-[state=active]:text-ink data-[state=active]:after:scale-x-100"
            >
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="itinerary" className="focus-visible:outline-offset-8">
          <ItineraryTimeline days={pkg.itinerary} attractions={attractions} />
        </Tabs.Content>

        <Tabs.Content value="glance" className="focus-visible:outline-offset-8">
          <ul className="grid gap-3 sm:grid-cols-2">
            {pkg.chips.map((c) => (
              <li key={c} className="flex items-start gap-3 text-[0.95rem]">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-jade text-[0.75rem] text-river-deep">
                  <CheckIcon />
                </span>
                {c}
              </li>
            ))}
            <li className="flex items-start gap-3 text-[0.95rem]">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-jade text-[0.75rem] text-river-deep">
                <CheckIcon />
              </span>
              {plural(pkg.itinerary.length, "day", "days")} · {plural(pkg.itinerary.reduce((n, d) => n + d.stops.filter((s) => s.kind === "visit").length, 0), "stop", "stops")}
            </li>
          </ul>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
