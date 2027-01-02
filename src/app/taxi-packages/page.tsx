import type { Metadata } from "next";
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { Suspense } from "react";
import { getCabFares, listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { PackageCard } from "@/features/cab-booking/components/package-card";
import { PackageFilters } from "@/features/cab-booking/components/package-filters";
import { PackageSearchBar } from "@/features/cab-booking/components/package-search-bar";
import { PACKAGES_PATH, packagesHref } from "@/features/cab-booking/search";
import { RippleTile } from "@/features/tours/components/tour-card";
import { ArrowUpRightIcon } from "@/ui/icons";
import { formatInr } from "@/features/experiences/format";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { gapsOf } from "@/features/sections/components/added-sections";
import { LIST_PAGE_SLOTS } from "@/features/settings/list-page-slots";
import { getSiteSettings } from "@/features/settings/server/settings.service";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/** Kept out of Google only while no package is published (an empty page), like in the sitemap. */
export async function generateMetadata(): Promise<Metadata> {
  const packages = await listLivePackageSlugs();
  return {
    title: "Sightseeing Taxi Packages in Meghalaya & Assam",
    description: "Ready-made sightseeing trips with a private cab, priced per cab for the whole trip.",
    alternates: { canonical: PACKAGES_PATH },
    ...(!packages.length && { robots: { index: false, follow: true } }),
  };
}

/**
 * "All locations": one card per place (only places with a package of the searched duration).
 * A searched location: its packages, with the other locations as regions to tap.
 */
export default function TaxiPackagesPage({ searchParams }: PageProps<"/taxi-packages">) {
  return (
    <SiteShell section="" dockAction={null}>
      <section aria-labelledby="pk-title" className="wrap flex flex-col gap-4 pt-[calc(var(--header-h)+1rem)] md:pt-[calc(var(--header-h)+1.75rem)]">
        <Suspense fallback={<Crumbs />}>
          <LocationCrumbs searchParams={searchParams} />
        </Suspense>
        <h1 id="pk-title" className="font-display text-[clamp(1.75rem,3.4vw,2.75rem)] leading-[1.02] font-bold tracking-[-0.03em]">
          Sightseeing taxi packages
        </h1>
      </section>
      <Suspense fallback={<div className="wrap pt-5"><div className="h-16 animate-pulse rounded-xl bg-cloud" /></div>}>
        <Rows searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

/**
 * Home / Taxi packages; with a location picked (?loc=guwahati), Home / Taxi packages /
 * Guwahati, the location as plain text, not a link (client request, 21 Dec 2026).
 */
function Crumbs({ location }: { location?: string }) {
  const home = { label: "Home", href: "/" };
  return location ? (
    <Breadcrumbs trail={[home, { label: "Taxi packages", href: PACKAGES_PATH }]} current={location} />
  ) : (
    <Breadcrumbs trail={[home]} current="Taxi packages" />
  );
}

async function LocationCrumbs({ searchParams }: { searchParams: PageProps<"/taxi-packages">["searchParams"] }) {
  const sp = await searchParams;
  const loc = typeof sp.loc === "string" ? sp.loc : "";
  if (!loc) return <Crumbs />;
  const location = (await getCabFares()).packageLocations().find((l) => l.id === loc);
  return <Crumbs location={location?.name} />;
}

async function Rows({ searchParams }: { searchParams: PageProps<"/taxi-packages">["searchParams"] }) {
  const sp = await searchParams;
  const loc = typeof sp.loc === "string" ? sp.loc : "";
  const days = typeof sp.days === "string" ? Number(sp.days) || 0 : 0;
  const fares = await getCabFares();
  // The sections staff added above and below the list (Admin → Site settings, 30 Dec 2026).
  const gap = gapsOf((await getSiteSettings()).listPages.taxiPackages, LIST_PAGE_SLOTS);
  const { packages } = fares.catalog;
  const locations = fares.packageLocations();
  // One location's packages at a time (the searched one, else the first); the others are listed as regions to tap.
  const current = locations.find((l) => l.id === loc) ?? locations[0];
  const others = locations.filter((l) => l !== current);
  const chosen = current && current.id === loc && days;
  const list = current ? fares.packagesIn(current.id).filter((p) => !chosen || p.days === days) : [];

  /** "All locations": every place that has a package of the chosen length (any length if none chosen). */
  // No packages at all: the "everywhere" list with its own message, whatever was searched (22 Dec 2026).
  const none = !packages.length;
  const everywhere = !loc || none;
  const places = locations
    .map((l) => ({ ...l, here: fares.packagesIn(l.id).filter((p) => !days || p.days === days) }))
    .filter((l) => l.here.length);
  const locationLabel = loc ? (current?.name ?? "All locations") : "All locations";
  const durationLabel = days ? `${days} Day${days > 1 ? "s" : ""}` : "Any duration";

  return (
    <PhotoTextScope data={[list, places]}>
    <>
      <div className="wrap pt-5">
        <PackageSearchBar
          locationLabel={locationLabel}
          durationLabel={durationLabel}
          box={{ config: fares.boxConfig(), initial: { tab: "sightseeing", loc, days } }}
        />
      </div>
      {gap("top", "pt-10 md:pt-12")}
      <div className="wrap flex flex-col gap-8 pt-8 pb-14 md:gap-10 md:pt-10 md:pb-18">
        {everywhere ? (
          <section id="pk-results" aria-labelledby="pk-results-title" className="flex scroll-mt-[calc(var(--header-h)+1.5rem)] flex-col gap-6 md:gap-8">
            <div className="flex flex-col gap-1.5">
              <h2 id="pk-results-title" className="font-display text-title font-bold tracking-[-0.03em]">
                Choose where to go
              </h2>
              <p className="text-[0.95rem] text-moss">
                {none
                  ? "No taxi packages yet. Call or WhatsApp us and we'll plan a sightseeing cab for you."
                  : !places.length
                  ? "No packages for that duration yet."
                  : `Pick a place to see its ${days ? `${days} day ` : ""}sightseeing taxi packages.`}
              </p>
            </div>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {places.map((l) => {
                const prices = l.here.map(packageFrom).filter((price) => price > 0);
                return (
                  <li key={l.id}>
                    <PlaceTile
                      href={packagesHref(l.id, days || null)}
                      name={l.name}
                      // Its first package's cover.
                      image={l.here.find((p) => p.cover)?.cover || null}
                      count={l.here.length}
                      from={prices.length ? Math.min(...prices) : 0}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {!everywhere && current ? (
          <section id="pk-results" aria-labelledby="pk-results-title" className="flex scroll-mt-[calc(var(--header-h)+1.5rem)] flex-col gap-8">
            <h2 id="pk-results-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {current.name} taxi packages
            </h2>
            {list.length ? (
              // Filter chips: All, Duration and Price (client request, 19 Dec 2026).
              <PackageFilters
                emptyName={current.name}
                items={list.map((p) => ({
                  slug: p.slug,
                  days: p.days,
                  price: packageFrom(p),
                  card: <PackageCard pkg={p} from={packageFrom(p)} sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw" />,
                }))}
              />
            ) : (
              <p className="text-moss">No {current.name} packages for that duration yet.</p>
            )}
          </section>
        ) : null}

        {!everywhere && others.length ? (
          <section aria-labelledby="pk-regions" className="flex flex-col gap-6">
            <h2 id="pk-regions" className="font-display text-[1.5rem] font-bold tracking-[-0.02em] md:text-title">
              Taxi packages in other places
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {others.map((l) => {
                const here = fares.packagesIn(l.id);
                // Its first package's cover.
                const image = here.find((p) => p.cover)?.cover || null;
                return (
                  <li key={l.id}>
                    <Link
                      href={packagesHref(l.id, null)}
                      prefetch
                      data-scroll-to="pk-results"
                      className="group relative block aspect-square overflow-clip rounded-xl bg-river"
                    >
                      {image ? (
                        <Image
                          src={image}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw"
                          className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.05]"
                        />
                      ) : (
                        <RippleTile />
                      )}
                      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/90 via-river-deep/25 to-transparent" />
                      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 text-fog sm:p-4">
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="font-display text-[1.15rem] leading-tight font-bold tracking-[-0.02em] sm:text-[1.3rem]">{l.name}</span>
                          <span className="text-[0.82rem] text-fog/85 sm:text-[0.88rem]">
                            {here.length} <span className="sm:hidden">package{here.length === 1 ? "" : "s"}</span>
                            <span className="max-sm:hidden">taxi package{here.length === 1 ? "" : "s"} available</span>
                          </span>
                        </span>
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mandarin text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                          <ArrowUpRightIcon />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
      {gap("bottom", "pb-14 md:pb-18")}
    </>
    </PhotoTextScope>
  );
}

/** One place on the "All locations" view: its photo, how many packages, and the lowest price. */
function PlaceTile({ href, name, image, count, from }: { href: string; name: string; image: string | null; count: number; from: number }) {
  return (
    <Link
      href={href}
      prefetch
      data-scroll-to="pk-results"
      className="group relative flex aspect-[4/3] flex-col justify-end overflow-clip rounded-2xl bg-river text-fog transition-[translate,box-shadow] duration-500 ease-out-expo hover:-translate-y-1 hover:shadow-[0_22px_40px_-20px_rgb(8_44_41/0.65)] sm:aspect-[4/5]"
    >
      {image ? (
        <Image
          src={image}
          alt=""
          fill
          sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 30vw, (min-width: 640px) 46vw, 92vw"
          className="object-cover transition-[scale] duration-[1.2s] ease-out-expo group-hover:scale-[1.05]"
        />
      ) : (
        <RippleTile />
      )}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/95 via-river-deep/30 to-transparent" />
      <span className="absolute top-3.5 left-3.5 rounded-full bg-fog/95 px-3 py-1 text-[0.8rem] font-medium text-ink">
        {count} package{count === 1 ? "" : "s"}
      </span>
      <span className="relative flex flex-col gap-3 p-4 md:p-5">
        <span className="font-display text-[1.6rem] leading-none font-bold tracking-[-0.025em]">{name}</span>
        <span className="flex items-center justify-between gap-3 border-t border-fog/20 pt-3">
          {from > 0 ? (
            <span className="flex flex-col">
              <span className="text-[0.72rem] text-fog/70">Starting from</span>
              <span className="font-mono text-[1.1rem] font-semibold tabular-nums">
                {formatInr(from)} <span className="font-sans text-[0.75rem] font-normal text-fog/70">per cab</span>
              </span>
            </span>
          ) : (
            <span className="text-[0.95rem] font-semibold">Price on request</span>
          )}
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-mandarin text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
            <ArrowUpRightIcon />
          </span>
        </span>
      </span>
    </Link>
  );
}
