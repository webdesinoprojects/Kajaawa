"use client";

/**
 * Admin → Cab inventory → All stock (decision 3, 20 Dec 2026; replaced Cab fares → Availability):
 * every trip on the day picked, grouped by kind, each cab with "free of count" and how many are
 * booked. The same search and filter buttons as Set stock, plus a destination filter. A trip's
 * bookings fold out under it; "Change numbers" opens it in Set stock.
 */
import Link from "next/link";
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { card, inputClass } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, ChevronDownIcon } from "@/ui/icons";
import { INVENTORY_KINDS, type DayCab, type DayTrip, type InventoryKind, type StockDay } from "../../cab-inventory.types";
import { FEW_LEFT } from "../../stock-pools";
import { matches } from "./set-stock";

type Filter = "all" | InventoryKind;
const NONE = "-";

const GROUPS: { title: string; kinds: InventoryKind[] }[] = [
  { title: "Outstation routes", kinds: ["oneway", "round"] },
  { title: "Airport transfers", kinds: ["from", "to"] },
  { title: "Taxi packages", kinds: ["package"] },
  { title: "Hourly rentals", kinds: ["hourly"] },
];

export function AllStock({ data }: { data: StockDay }) {
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dest, setDest] = useState("");
  const inDest = (t: DayTrip) => !dest || (dest === NONE ? !t.destinations.length : t.destinations.includes(dest));
  const shown = data.trips.filter((t) => (filter === "all" || t.kind === filter) && inDest(t) && matches(t, typed));
  const countOf = (f: Filter) => data.trips.filter((t) => (f === "all" || t.kind === f) && inDest(t)).length;
  const unticked = data.trips.some((t) => !t.destinations.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <label className="sr-only" htmlFor="all-stock-search">
            Find a trip
          </label>
          <input
            id="all-stock-search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Find a trip, e.g. “guw shi”"
            autoComplete="off"
            className={`${inputClass()} h-11! max-w-md flex-1 px-4!`}
          />
          <label className="sr-only" htmlFor="all-stock-dest">
            Destination
          </label>
          <select id="all-stock-dest" value={dest} onChange={(e) => setDest(e.target.value)} className={`${inputClass()} h-11! w-auto! appearance-auto px-3!`}>
            <option value="">Every destination</option>
            {data.destinations.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
            {unticked ? <option value={NONE}>Not on any destination</option> : null}
          </select>
        </div>
        <div role="group" aria-label="Show trips of one kind" className="flex flex-wrap gap-2">
          {([{ id: "all", label: "All" }, ...INVENTORY_KINDS] as { id: Filter; label: string }[]).map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={filter === k.id}
              onClick={() => setFilter(k.id)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[0.88rem] transition-colors ${filter === k.id ? "border-river bg-river text-cloud" : "border-ink/15 bg-white text-ink hover:border-ink/35"}`}
            >
              {k.label} <span className={filter === k.id ? "text-cloud/70" : "text-moss"}>{countOf(k.id)}</span>
            </button>
          ))}
        </div>
      </div>

      <Legend />

      {shown.length ? (
        GROUPS.map((g) => {
          const lines = shown.filter((t) => g.kinds.includes(t.kind));
          if (!lines.length) return null;
          return (
            <section key={g.title} className="flex flex-col gap-2">
              <h2 className="font-display text-[1.15rem] font-semibold tracking-[-0.01em]">{g.title}</h2>
              <ul className={`${card} divide-y divide-ink/10 overflow-hidden`}>
                {lines.map((t) => (
                  <TripLine key={t.pool} trip={t} canEdit={data.canEdit} />
                ))}
              </ul>
            </section>
          );
        })
      ) : (
        <p className="text-moss">No trip matches{typed.trim() ? ` “${typed.trim()}”` : ""} with these filters.</p>
      )}
    </div>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8rem] text-moss">
      <span>Each cab: free of how many the trip has, on this day.</span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-[#f4c58a]" /> {FEW_LEFT} or fewer free
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-ink" /> full
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-alert" /> overbooked
      </span>
      <span>Phone bookings are not counted.</span>
    </p>
  );
}

/** "Dzire · 3 of 4 free", coloured by how full it is. */
function CabChip({ cab }: { cab: DayCab }) {
  const short = cab.name.replace(/\s*\/\s*Similar$/i, "");
  const tone =
    cab.free < 0
      ? "bg-alert text-white"
      : cab.count === 0
        ? "bg-ink/[0.06] text-moss"
        : cab.free === 0
          ? "bg-ink text-cloud"
          : cab.free <= FEW_LEFT
            ? "bg-[#fdebd3] text-[#9a4a06]"
            : "bg-fog text-ink";
  const text = cab.free < 0 ? `overbooked by ${-cab.free}` : cab.count === 0 ? "none set" : cab.free === 0 ? `full (${cab.count})` : `${cab.free} of ${cab.count} free`;
  return (
    <span className={`flex flex-col rounded-lg px-2.5 py-1 text-[0.78rem] leading-tight tabular-nums ${tone}`}>
      <span className="font-medium">
        {short} · {text}
      </span>
      {cab.booked ? (
        <span className="opacity-80">
          {cab.booked} booked{cab.waiting ? ` (${cab.waiting} waiting for payment)` : ""}
        </span>
      ) : null}
    </span>
  );
}

function TripLine({ trip, canEdit }: { trip: DayTrip; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium">
            {trip.title}
            {trip.draft ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] font-normal text-moss">Draft</span> : null}
          </span>
          <span className="text-[0.82rem] text-moss">{trip.detail}</span>
        </div>
        <div className="flex items-center gap-3 text-[0.85rem]">
          {trip.booked ? (
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex cursor-pointer items-center gap-1 font-medium text-river underline-offset-4 hover:underline">
              {trip.booked} booking{trip.booked === 1 ? "" : "s"}
              <ChevronDownIcon className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          ) : (
            <span className="text-moss">No bookings</span>
          )}
          <Link href={`${ADMIN_PATHS.cabInventory}?open=${encodeURIComponent(trip.pool)}`} className="text-moss underline-offset-4 hover:text-ink hover:underline">
            {canEdit ? "Change numbers" : "Open"}
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {trip.cabs.map((c) => (
          <CabChip key={c.key} cab={c} />
        ))}
      </div>
      {open ? (
        trip.bookings ? (
          <ul className="mt-1 flex flex-col divide-y divide-ink/10 rounded-xl border border-ink/10 bg-fog/40 text-[0.88rem]">
            {trip.bookings.map((b, i) => (
              <li key={`${b.ref}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} className="flex items-center gap-1 font-mono font-semibold text-river hover:underline">
                  {b.ref}
                  <ArrowUpRightIcon className="text-[0.8em]" />
                </Link>
                <span>{b.name}</span>
                <span className="text-moss">{b.cab}</span>
                <span className="text-moss tabular-nums">
                  pickup {b.pickupDate} {b.pickupTime}
                </span>
                {b.waiting ? <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">waiting for payment</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.85rem] text-moss">Who booked is shown only to staff with “Cab enquiries &amp; bookings” access.</p>
        )
      ) : null}
    </li>
  );
}
