/**
 * "Other taxi services from <city>": the other routes that start there, its
 * airport transfers and hourly rentals. Each card opens its cab page (or the
 * search, when that route has no page of its own).
 */
import Link from "next/link";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { formatInr } from "@/features/experiences/format";
import { ArrowUpRightIcon, CarIcon, ClockIcon, DepartIcon } from "@/ui/icons";
import { norm } from "../rules";
import { SEARCH_PATH, airportSearchHref, hourlySearchHref, routeSearchHref } from "../search";

export async function OtherServices({ city, exclude }: { city: string; exclude: string }) {
  const fares = await getCabFares();
  const { routes, transfers } = fares.catalog;
  // This city's own hourly packages, shortest first.
  const hourly = fares.hourlyOf(city);
  const minOf = (xs: number[]) => Math.min(...xs);
  const items: { title: string; text: string; href: string; icon: React.ReactNode }[] = [
    ...routes
      .filter((r) => norm(r.from) === norm(city) && r.id !== exclude)
      .map((r) => ({
        title: `${r.from} to ${r.to} cabs`,
        text: `${r.distanceKm} km · ${r.duration} · from ${formatInr(minOf(r.fares.map((f) => f.oneWay)))}`,
        href: r.page ? `/cars/${r.page}/` : routeSearchHref(r.from, r.to),
        icon: <CarIcon />,
      })),
    ...transfers
      .filter((t) => norm(t.area) === norm(city))
      .map((t) => ({
        title: `${t.airport} transfer`,
        text: `${city} ⇄ airport · ${t.duration} · from ${formatInr(minOf(t.fares.flatMap((f) => [f.pickup, f.drop].filter((n): n is number => !!n))))}`,
        // Opens the airport search with the trip already filled in: this city to the airport.
        href: airportSearchHref("to", t.area, t.airport),
        icon: <DepartIcon />,
      })),
    ...(hourly.length
      ? [
          {
            title: `Local hourly rental in ${city}`,
            text: `${hourly.length === 1 ? `${hourly[0]!.hours} hours` : `${hourly.length} packages, ${hourly[0]!.hours} to ${hourly.at(-1)!.hours} hours`}, from ${formatInr(minOf(hourly.flatMap((h) => h.fares.map((f) => f.fare))))}`,
            href: hourlySearchHref(city, hourly[0]!.id),
            icon: <ClockIcon />,
          },
        ]
      : []),
  ];
  if (!items.length) return null;

  return (
    <section aria-labelledby="other-title" className="mx-2 rounded-2xl bg-river-deep py-10 text-fog md:mx-4 md:py-12">
      <div className="wrap flex flex-col gap-8">
        <h2 id="other-title" className="font-display text-title font-bold tracking-[-0.03em]">
          Other taxi services from {city}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.title}>
              <Link href={i.href} prefetch={i.href.startsWith(SEARCH_PATH) ? true : "auto"} className="group flex h-full items-start gap-4 rounded-xl bg-white/[0.06] p-5 transition-colors hover:bg-white/10">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-jade text-[1.1rem] text-river-deep">{i.icon}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-display text-[1.05rem] font-semibold">{i.title}</span>
                  <span className="text-[0.85rem] text-fog/70">{i.text}</span>
                </span>
                <ArrowUpRightIcon className="mt-1 shrink-0 text-jade transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
