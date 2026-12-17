import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { addDays } from "@/features/cab-booking/rules";
import { NO_DESTINATION, type AvailabilityLine, type LineCab, type RouteAvailability } from "../../route-availability.types";

/**
 * Admin → Cab fares → Availability (decided 17 Dec 2026): pick a destination and a day; every route,
 * airport transfer, taxi package and hourly city that ticks it, with each cab it offers: free, in
 * stock, booked. Stock is shared per area, so the line says whose cabs it uses. Server component:
 * the destination and the day are in the address, chosen by links and a plain form.
 */

const BASE = `${ADMIN_PATHS.cabFares}availability/`;
const href = (destination: string, date?: string) => `${BASE}?destination=${encodeURIComponent(destination)}${date ? `&date=${date}` : ""}`;
const longDate = (date: string) => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** How a cab looks: overbooked, full, nearly full (a third or less left), fine, or none in stock. */
function state(c: LineCab): "none" | "over" | "full" | "low" | "ok" {
  if (c.total <= 0 && c.taken === 0) return "none";
  if (c.free < 0) return "over";
  if (c.free === 0) return "full";
  if (c.free * 3 <= c.total) return "low";
  return "ok";
}

const CHIP: Record<ReturnType<typeof state>, string> = {
  none: "border-ink/10 bg-fog/50 text-moss",
  over: "border-alert/40 bg-alert/10 text-alert",
  full: "border-ink bg-ink text-fog",
  low: "border-[#e5c264] bg-[#f6d98a]/60 text-ink",
  ok: "border-ink/12 bg-white text-ink",
};

const FREE: Record<ReturnType<typeof state>, (c: LineCab) => string> = {
  none: () => "none in stock",
  over: (c) => `overbooked by ${-c.free}`,
  full: () => "full",
  low: (c) => `${c.free} free`,
  ok: (c) => `${c.free} free`,
};

export function RouteAvailabilityView({ data }: { data: RouteAvailability }) {
  if (!data.destination) {
    return <p className="rounded-2xl border border-ink/10 bg-white px-5 py-8 text-center text-moss">No route, airport transfer, taxi package or hourly city ticks a destination yet.</p>;
  }
  const dest = data.destination;
  const isToday = data.date === data.today;
  return (
    <div className="flex flex-col gap-6">
      {/* Destination, then the day. */}
      <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4 sm:p-5">
        <div role="group" aria-label="Destination" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[0.9rem] font-medium">Destination</span>
          {data.destinations.map((d) => (
            <Link
              key={d.slug}
              href={href(d.slug, isToday ? undefined : data.date)}
              aria-current={d.slug === dest.slug ? "true" : undefined}
              className={`rounded-full border px-4 py-1.5 text-[0.92rem] transition-colors ${d.slug === NO_DESTINATION.slug ? "border-dashed" : ""} ${d.slug === dest.slug ? "border-ink bg-ink text-fog" : "border-ink/15 text-moss hover:border-ink/40 hover:text-ink"}`}
            >
              {d.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href(dest.slug, addDays(data.date, -1))} className={secondaryButton} aria-label="Previous day">
            ←
          </Link>
          <form action={BASE} method="get" className="flex items-center gap-2">
            <input type="hidden" name="destination" value={dest.slug} />
            <label htmlFor="av-date" className="sr-only">
              Day
            </label>
            <input id="av-date" type="date" name="date" defaultValue={data.date} className={`${inputClass()} h-11 w-auto`} />
            <button type="submit" className={secondaryButton}>
              Show
            </button>
          </form>
          <Link href={href(dest.slug, addDays(data.date, 1))} className={secondaryButton} aria-label="Next day">
            →
          </Link>
          {isToday ? null : (
            <Link href={href(dest.slug)} className="ml-1 text-[0.9rem] font-medium text-river underline underline-offset-4">
              Back to today
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[1.5rem] font-bold tracking-[-0.02em]">
          {dest.name} · {longDate(data.date)}
          {isToday ? <span className="ml-2 rounded-md bg-river/10 px-2 py-0.5 align-middle text-[0.8rem] font-medium text-river">Today</span> : null}
        </h2>
        {dest.slug === NO_DESTINATION.slug ? (
          <p className="max-w-[75ch] text-[0.9rem] text-ink">
            These routes, airport transfers, taxi packages and hourly cities tick no destination, so no destination&apos;s Cabs page shows them. To list one under a destination, tick it in its own screen (Routes, Airport, Taxi packages, or Settings for hourly cities).
          </p>
        ) : null}
        <p className="max-w-[75ch] text-[0.9rem] text-moss">
          Cabs are shared: every trip that starts in the same area uses the same cars, so a booking on one route also lowers the free cabs on the others from that area. Each cab shows <strong className="font-medium text-ink">free</strong>, then in stock and booked
          (and how many of those are this route&apos;s).
        </p>
      </div>

      {data.groups.length ? (
        data.groups.map((g) => (
          <section key={g.id} aria-labelledby={`av-${g.id}`} className="flex flex-col gap-3">
            <h3 id={`av-${g.id}`} className="font-display text-[1.15rem] font-bold tracking-[-0.01em]">
              {g.title} <span className="font-sans text-[0.9rem] font-normal text-moss">({g.lines.length})</span>
            </h3>
            <ul className="flex flex-col gap-3">
              {g.lines.map((l) => (
                <Line key={l.id} line={l} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="rounded-2xl border border-ink/10 bg-white px-5 py-8 text-center text-moss">Nothing ticks {dest.name} yet.</p>
      )}

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.82rem] text-moss">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded bg-white ring-1 ring-ink/20" /> Free</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded bg-[#f6d98a]" /> Nearly full (a third or less left)</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded bg-ink" /> Full</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded bg-alert/30" /> Overbooked (the stock was lowered after bookings were made)</li>
      </ul>
      <p className="text-[0.82rem] text-moss">
        Counted like the website: confirmed bookings, and bookings waiting for payment that are still inside their hold. Bookings taken by phone aren&apos;t in the system yet, so they aren&apos;t counted. Change the
        number of cabs in Areas and stock.
      </p>
    </div>
  );
}

function Line({ line }: { line: AvailabilityLine }) {
  const others = line.pool?.cities.filter((c) => c.toLowerCase() !== line.pickup.toLowerCase()) ?? [];
  return (
    <li className="rounded-2xl border border-ink/10 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-display text-[1.1rem] font-semibold">{line.title}</p>
        <p className="text-[0.85rem] text-moss">
          {line.bookedHere ? `${line.bookedHere} ${line.bookedHere === 1 ? "booking" : "bookings"} on this route` : "No bookings on this route"}
          {line.waitingHere ? ` (${line.waitingHere} waiting for payment)` : ""}
        </p>
      </div>
      <p className="mt-0.5 text-[0.85rem] text-moss">
        {line.pool
          ? `Starts in ${line.pickup}: uses ${line.pool.name}'s cabs${others.length ? `, shared with every trip starting in ${others.join(", ")}` : ""}.`
          : `Starts in ${line.pickup}, which is in no area in Areas and stock, so it has no cabs to book online.`}
      </p>
      {line.cabs.length ? (
        <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
          {line.cabs.map((c) => {
            const s = state(c);
            return (
              <li key={c.key} className={`flex flex-col gap-0.5 rounded-xl border px-3 py-2.5 ${CHIP[s]}`}>
                <span className="text-[0.85rem] font-medium">{c.name}</span>
                <span className="font-display text-[1.25rem] leading-tight font-bold tabular-nums">{FREE[s](c)}</span>
                <span className={`text-[0.78rem] tabular-nums ${s === "full" ? "text-fog/75" : "opacity-75"}`}>
                  {c.total} in stock · {c.taken} booked{c.here ? ` (${c.here} here)` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-[0.88rem] text-moss">This line has no cab prices yet.</p>
      )}
      {line.bookedHere ? <Bookings line={line} /> : null}
    </li>
  );
}

/**
 * The bookings on this route on this day, folded away under the cabs (decided 17 Dec 2026): each
 * booking (reference opening it, customer, cab, pickup time) for staff who can open Cab enquiries &
 * bookings; for everyone else how many per cab.
 */
function Bookings({ line }: { line: AvailabilityLine }) {
  const perCab = line.cabs.filter((c) => c.here).map((c) => `${c.name}: ${c.here}`);
  return (
    <details className="group mt-3 border-t border-ink/10 pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[0.9rem] font-medium text-river [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        {line.bookedHere === 1 ? "See the booking on this route" : `See the ${line.bookedHere} bookings on this route`}
      </summary>
      {line.bookings ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {line.bookings.map((b) => (
            <li key={`${b.ref}-${b.cab}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-fog/60 px-3 py-2 text-[0.88rem]">
              <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} className="font-mono font-medium text-river underline underline-offset-4">
                {b.ref}
              </Link>
              <span className="font-medium">{b.name}</span>
              <span className="text-moss">{b.cab}</span>
              <span className="text-moss tabular-nums">pickup {b.pickupTime}</span>
              {b.waiting ? <span className="rounded-md bg-[#f6d98a]/70 px-2 py-0.5 text-[0.75rem]">waiting for payment</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-2 flex flex-col gap-1 text-[0.88rem]">
          <p>{perCab.join(" · ")}</p>
          <p className="text-[0.82rem] text-moss">Customer names and booking references are shown to staff who can open Cab enquiries &amp; bookings.</p>
        </div>
      )}
    </details>
  );
}
