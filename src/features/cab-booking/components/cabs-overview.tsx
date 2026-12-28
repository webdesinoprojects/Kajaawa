/**
 * The /cars/ page's booking sections, under the booking box: popular outstation
 * routes, sightseeing taxi packages, airport transfers and hourly rentals.
 * `destination`: only the rows that tick it (a destination's Cabs page, 17 Dec 2026; before, the
 * ones starting or ending at its places); a section with nothing left is left out. Without it,
 * everything.
 */
import Link from "next/link";
import { CARS_SECTION_TITLES, type CarsSectionKey } from "@/content/cabs/schema";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import {
  packageFrom,
  slabLabel,
} from "@/features/cab-booking/server/fare-engine";
import { formatInr } from "@/features/experiences/format";
import { ArrowUpRightIcon } from "@/ui/icons";
import { cabsForDestination } from "../cab-places";
import { Rail } from "@/ui/rail";
import { PackageCard } from "./package-card";
import {
  PACKAGES_PATH,
  PACKAGES_ROW_ID,
  airportSearchHref,
  hourlySearchHref,
  routeSearchHref,
} from "../search";

/** The four section titles; a destination's Cabs page (16 Dec 2026) and /cars/ (19 Dec 2026) can type their own. */
const STANDARD_TITLES: Record<CarsSectionKey, string> = CARS_SECTION_TITLES;

export async function CabsOverview({
  afterPackages,
  destination,
  titles = STANDARD_TITLES,
}: {
  /** Shown between the sightseeing packages and the airport / hourly sections. */
  afterPackages?: React.ReactNode;
  /** The destination's address. */
  destination?: string;
  titles?: typeof STANDARD_TITLES;
} = {}) {
  const catalog = (await getCabFares()).catalog;
  const { routes, transfers, packages, hourly } = destination
    ? cabsForDestination(catalog, destination)
    : catalog;
  // Each hourly package is one city's (25 Dec 2026).
  const hourlyCities = [...new Set(hourly.map((h) => h.city))];
  const minFare = (fares: { fare: number }[]) =>
    Math.min(...fares.map((f) => f.fare));

  return (
    <>
      {routes.length ? (
      <section
        aria-labelledby="routes-title"
        className="wrap flex flex-col gap-8 pt-12 md:pt-16"
      >
        <h2
          id="routes-title"
          className="font-display text-title font-bold tracking-[-0.03em]"
        >
          {titles.outstation}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {routes.map((r) => (
            <li key={r.id}>
              <Link
                href={
                  r.page ? `/cars/${r.page}/` : routeSearchHref(r.from, r.to)
                }
                prefetch={r.page ? "auto" : true}
                className="group flex h-full flex-col gap-4 rounded-xl border border-ink/10 bg-fog p-5 transition-[border-color,translate] duration-300 ease-out-expo hover:-translate-y-px hover:border-ink/30"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-display text-[1.15rem] font-semibold tracking-[-0.01em]">
                    {r.from} <span className="text-moss">→</span> {r.to}
                  </span>
                  <ArrowUpRightIcon className="shrink-0 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
                </span>
                <span className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5 border-t border-ink/10 pt-4">
                  <span className="text-[0.88rem] text-moss">
                    {r.distanceKm} km · {r.duration}
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="text-[0.75rem] text-moss">from</span>
                    <span className="font-mono text-[1.15rem] font-semibold tabular-nums">
                      {formatInr(Math.min(...r.fares.map((f) => f.oneWay)))}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      ) : null}

      {packages.length ? (
        <section
          id={PACKAGES_ROW_ID}
          aria-labelledby="pk-title"
          className="flex scroll-mt-28 flex-col gap-8 pt-12 md:scroll-mt-36 md:pt-16"
        >
          <Rail
            label="Sightseeing taxi packages"
            heading={{
              id: "pk-title",
              title: titles.packages,
              action: (
                <Link
                  href={PACKAGES_PATH}
                  prefetch
                  className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]"
                >
                  See all
                </Link>
              ),
            }}
          >
            {packages.map((p) => (
              <div
                key={p.slug}
                className="w-[41vw] max-w-[12rem] shrink-0 snap-start sm:w-[17.5rem] sm:max-w-none"
              >
                <PackageCard pkg={p} from={packageFrom(p)} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {afterPackages}

      {transfers.length || hourlyCities.length ? (
      <section className={`wrap grid gap-10 pt-12 md:pt-16 lg:gap-12 ${transfers.length && hourlyCities.length ? "lg:grid-cols-2" : ""}`}>
        {transfers.length ? (
        <div className="flex flex-col gap-6">
          <h2 className="font-display text-title font-bold tracking-[-0.03em]">
            {titles.transfers}
          </h2>
          <ul className="flex flex-col border-b border-ink/12">
            {transfers.map((t) => (
              <li key={t.id} className="border-t border-ink/12">
                <Link
                  href={airportSearchHref("from", t.airport, t.area)}
                  prefetch
                  className="group flex items-center justify-between gap-4 py-4 transition-colors hover:text-river"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">
                      {t.airport} ⇄ {t.area}
                    </span>
                    <span className="text-[0.85rem] text-moss">
                      {t.distanceKm} km · {t.duration}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="text-[0.72rem] text-moss">from</span>
                    <span className="font-mono font-semibold whitespace-nowrap tabular-nums">
                      {formatInr(
                        Math.min(
                          ...t.fares.flatMap((f) =>
                            [f.pickup, f.drop].filter((n): n is number => !!n),
                          ),
                        ),
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        ) : null}
        {hourlyCities.length ? (
        <div className="flex flex-col gap-6">
          <h2 className="font-display text-title font-bold tracking-[-0.03em]">
            {titles.hourly}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[...hourly]
              .sort((a, b) => hourlyCities.indexOf(a.city) - hourlyCities.indexOf(b.city) || a.hours - b.hours)
              .map((h) => (
                <li key={h.id}>
                  <Link
                    href={hourlySearchHref(h.city, h.id)}
                    prefetch
                    className="flex h-full flex-col gap-2 rounded-xl bg-cloud p-4 transition-colors hover:bg-ink/8"
                  >
                    <span className="flex flex-col">
                      <span className="text-[0.8rem] text-moss">{h.city}</span>
                      <span className="font-display text-[1.05rem] font-semibold">{slabLabel(h)}</span>
                    </span>
                    <span className="text-[0.85rem] text-moss">
                      from{" "}
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        {formatInr(minFare(h.fares))}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
          <p className="text-[0.92rem] text-moss">
            Available in {hourlyCities.join(" and ")}. Choose the
            Hourly tab above to see every cab.
          </p>
        </div>
        ) : null}
      </section>
      ) : null}
    </>
  );
}
