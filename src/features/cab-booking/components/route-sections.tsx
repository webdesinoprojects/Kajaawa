"use client";

/**
 * A cab route page's own blocks (as the big booking sites do):
 *  - RouteSummary: distance, drive time and the starting fare, at a glance.
 *  - RouteCabOptions: one row per cab (picture, seats, AC, one-way and round-trip
 *    fare). It opens the search for this route with that cab already chosen; the search
 *    knows the date, so it decides "Book now" or "Send query" from the stock.
 */
import { formatInr } from "@/features/experiences/format";
import { IconStrip } from "@/ui/icon-strip";
import { ClockIcon, RupeeCheckIcon } from "@/ui/icons";
import { CabOptionRows } from "./cab-option-rows";
import type { CabQuote } from "../cab-booking.types";
import { routeSearchHref } from "../search";

export function RouteSummary({ distanceKm, duration, from }: { distanceKm: number; duration: string; from: number }) {
  return (
    <IconStrip
      label="Route details"
      items={[
        { icon: <RoadGlyph />, label: "Distance", text: `${distanceKm.toLocaleString("en-IN")} km` },
        { icon: <ClockIcon />, label: "Drive time", text: duration },
        { icon: <RupeeCheckIcon />, label: "Starting from", text: formatInr(from) },
      ]}
    />
  );
}

export function RouteCabOptions({ from, to, quotes }: { from: string; to: string; quotes: CabQuote[] }) {
  return (
    <CabOptionRows
      options={quotes.map((q) => ({
        vehicle: q.vehicle,
        fare: q.fare,
        note: q.altPerDay ? `Round trip from ${formatInr(q.altPerDay)}/day` : q.alt ? `Round trip ${formatInr(q.alt)}` : "one way",
        href: routeSearchHref(from, to, q.vehicle.id),
      }))}
    />
  );
}

function RoadGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1em] fill-current">
      <path d="M18 15a3 3 0 0 0-2.83 2H9.5a2.5 2.5 0 0 1 0-5h5a4.5 4.5 0 0 0 0-9H8.83A3 3 0 1 0 6 6a3 3 0 0 0 2.83-2h5.67a2.5 2.5 0 0 1 0 5h-5a4.5 4.5 0 0 0 0 9h5.67A3 3 0 1 0 18 15z" />
    </svg>
  );
}
