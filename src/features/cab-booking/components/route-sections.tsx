"use client";

/**
 * A cab route page's own blocks (as the big booking sites do):
 *  - RouteSummary: distance, drive time and the starting fare, at a glance.
 *  - RouteCabOptions: one card per cab (outline, seats, AC, one-way and round-trip
 *    fare). It opens the search for this route with that cab already chosen; the search
 *    knows the date, so it decides "Book now" or "Send query" from the stock.
 */
import { useRouter } from "next/navigation";
import { formatInr } from "@/features/experiences/format";
import { ArrowRightIcon, ClockIcon, RupeeCheckIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";
import type { CabQuote } from "../cab-booking.types";
import type { Route, Vehicle } from "@/content/cab-booking/schema";
import { groupLabel } from "../round-days";
import { routeSearchHref } from "../search";

export function RouteSummary({ distanceKm, duration, from }: { distanceKm: number; duration: string; from: number }) {
  const items = [
    { icon: <RoadGlyph />, label: "Distance", value: `${distanceKm.toLocaleString("en-IN")} km` },
    { icon: <ClockIcon />, label: "Drive time", value: duration },
    { icon: <RupeeCheckIcon />, label: "Starting from", value: formatInr(from) },
  ];
  return (
    <dl className="grid grid-cols-3 gap-3 sm:gap-4">
      {items.map((i) => (
        <div key={i.label} className="flex flex-col gap-2 rounded-xl bg-cloud p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-river text-[1.1rem] text-jade sm:size-12">{i.icon}</span>
          <span className="flex flex-col">
            <dt className="text-[0.78rem] text-moss sm:text-[0.85rem]">{i.label}</dt>
            <dd className="font-display text-[1.05rem] leading-tight font-bold tracking-[-0.01em] sm:text-[1.35rem]">{i.value}</dd>
          </span>
        </div>
      ))}
    </dl>
  );
}

export function RouteCabOptions({ from, to, quotes }: { from: string; to: string; quotes: CabQuote[] }) {
  const router = useRouter();
  const card = "group flex h-full w-full cursor-pointer flex-col gap-3 rounded-xl border border-ink/10 bg-fog p-4 text-left transition-[border-color,translate] duration-300 ease-out-expo hover:-translate-y-px hover:border-ink/30";
  return (
    // From tablets up, rows of 3 (6 on wide screens) at a fixed width, centred, as on the taxi
    // pages: any number of cabs sits in the middle (client request, 21 Dec 2026).
    <ul className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:flex-wrap md:justify-center md:gap-4 md:overflow-visible md:px-0">
      {quotes.map((q) => (
        <li key={q.vehicle.id} className="w-[46vw] max-w-52 shrink-0 snap-start md:w-[calc((100%-2rem)/3)] md:max-w-none lg:w-[calc((100%-5rem)/6)]">
          <button type="button" className={card} onClick={() => router.push(routeSearchHref(from, to, q.vehicle.id))}>
            <CabPicture vehicle={q.vehicle} className="aspect-4/3 overflow-hidden" />
            <span className="flex flex-col gap-1">
              <span className="font-display text-[0.98rem] leading-snug font-semibold">{q.vehicle.category}</span>
              <span className="text-[0.8rem] text-moss">
                {q.vehicle.name} · {q.vehicle.seats} seats · {q.vehicle.ac ? "AC" : "Non AC"}
              </span>
            </span>
            <span className="mt-auto flex flex-wrap items-end justify-between gap-2 border-t border-ink/10 pt-3">
              <span className="flex min-w-min flex-1 basis-0 flex-col">
                <span className="font-mono text-[1.1rem] font-semibold tabular-nums">{formatInr(q.fare)}</span>
                <span className="text-[0.7rem] text-moss">{q.altPerDay ? `Round trip from ${formatInr(q.altPerDay)}/day` : q.alt ? `Round trip ${formatInr(q.alt)}` : "one way"}</span>
              </span>
              <span className="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-ink text-fog transition-colors group-hover:bg-mandarin">
                <ArrowRightIcon />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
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
