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
import type { Route, Vehicle } from "@/content/cab-booking/schema";
import { groupLabel } from "../round-days";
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

/** Round-trip prices per day by trip length, under the cab cards (25 Dec 2026); nothing when the route has none. */
export function RoundTripPrices({ route, vehicles }: { route: Pick<Route, "roundDays" | "fares">; vehicles: readonly Pick<Vehicle, "id" | "name">[] }) {
  const { roundDays } = route;
  const rows = vehicles.flatMap((v) => {
    const perDay = route.fares.find((f) => f.vehicle === v.id)?.perDay;
    return perDay ? [{ ...v, perDay }] : [];
  });
  if (!roundDays.length || !rows.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-display text-[1.3rem] font-bold tracking-[-0.02em]">Round trip price per day</h3>
      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-fog">
        <table className="w-full min-w-max border-collapse text-left text-[0.95rem]">
          <thead className="bg-cloud text-[0.85rem] text-moss">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Cab</th>
              {roundDays.map((from, i) => (
                <th key={from} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">{groupLabel(roundDays, i)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="px-4 py-3 font-medium">{r.name}</th>
                {r.perDay.map((p, i) => (
                  <td key={i} className="px-4 py-3 font-mono whitespace-nowrap tabular-nums">{formatInr(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.88rem] text-moss">Total = number of days × the price for that trip length. The pickup and return days both count.</p>
    </div>
  );
}

function RoadGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1em] fill-current">
      <path d="M18 15a3 3 0 0 0-2.83 2H9.5a2.5 2.5 0 0 1 0-5h5a4.5 4.5 0 0 0 0-9H8.83A3 3 0 1 0 6 6a3 3 0 0 0 2.83-2h5.67a2.5 2.5 0 0 1 0 5h-5a4.5 4.5 0 0 0 0 9h5.67A3 3 0 1 0 18 15z" />
    </svg>
  );
}
