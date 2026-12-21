"use client";

/**
 * A cab route page's own blocks (as the big booking sites do):
 *  - RouteSummary: distance, drive time and the starting fare, at a glance.
 *  - RouteCabOptions: one card per cab (outline, seats, AC, one-way and round-trip
 *    fare). "Book" opens the search for this route with that cab already chosen.
 */
import { useRouter } from "next/navigation";
import { formatInr } from "@/features/experiences/format";
import { ArrowRightIcon, ClockIcon, RupeeCheckIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";
import type { CabQuote } from "../cab-booking.types";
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

/** `queryOnly`: the page takes queries only (its "Book online" off): each card opens the enquiry form. */
export function RouteCabOptions({ from, to, quotes, queryOnly = false }: { from: string; to: string; quotes: CabQuote[]; queryOnly?: boolean }) {
  const router = useRouter();
  const card = "group flex h-full w-full cursor-pointer flex-col gap-3 rounded-xl border border-ink/10 bg-fog p-4 text-left transition-[border-color,translate] duration-300 ease-out-expo hover:-translate-y-px hover:border-ink/30";
  return (
    // From tablets up, rows of 3 (6 on wide screens) at a fixed width, centred, as on the taxi
    // pages: any number of cabs sits in the middle (client request, 21 Dec 2026).
    <ul className="scrollbar-none -mx-(--gutter-x) flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:flex-wrap md:justify-center md:gap-4 md:overflow-visible md:px-0">
      {quotes.map((q) => (
        <li key={q.vehicle.id} className="w-[46vw] max-w-52 shrink-0 snap-start md:w-[calc((100%-2rem)/3)] md:max-w-none lg:w-[calc((100%-5rem)/6)]">
          <CardShell queryOnly={queryOnly} className={card} onBook={() => router.push(routeSearchHref(from, to, q.vehicle.id))}>
            <CabPicture vehicle={q.vehicle} className="aspect-4/3 overflow-hidden" />
            <span className="flex flex-col gap-1">
              <span className="font-display text-[0.98rem] leading-snug font-semibold">{q.vehicle.category}</span>
              <span className="text-[0.8rem] text-moss">
                {q.vehicle.name} · {q.vehicle.seats} seats · {q.vehicle.ac ? "AC" : "Non AC"}
              </span>
            </span>
            <span className="mt-auto flex items-end justify-between gap-2 border-t border-ink/10 pt-3">
              <span className="flex flex-col">
                <span className="font-mono text-[1.1rem] font-semibold tabular-nums">{formatInr(q.fare)}</span>
                <span className="text-[0.7rem] text-moss">{q.alt ? `Round trip ${formatInr(q.alt)}` : "one way"}</span>
              </span>
              {queryOnly ? (
                <span className="shrink-0 rounded-full bg-mandarin px-3 py-1.5 font-display text-[0.78rem] font-semibold text-ink">Send query</span>
              ) : (
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-fog transition-colors group-hover:bg-mandarin">
                  <ArrowRightIcon />
                </span>
              )}
            </span>
          </CardShell>
        </li>
      ))}
    </ul>
  );
}

/** A cab card: a button to its search, or (query only) a link that opens the enquiry popup. */
function CardShell({ queryOnly, className, onBook, children }: { queryOnly: boolean; className: string; onBook: () => void; children: React.ReactNode }) {
  return queryOnly ? (
    <a href="#enquiry" className={className}>
      {children}
    </a>
  ) : (
    <button type="button" onClick={onBook} className={className}>
      {children}
    </button>
  );
}

function RoadGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1em] fill-current">
      <path d="M18 15a3 3 0 0 0-2.83 2H9.5a2.5 2.5 0 0 1 0-5h5a4.5 4.5 0 0 0 0-9H8.83A3 3 0 1 0 6 6a3 3 0 0 0 2.83-2h5.67a2.5 2.5 0 0 1 0 5h-5a4.5 4.5 0 0 0 0 9h5.67A3 3 0 1 0 18 15z" />
    </svg>
  );
}
