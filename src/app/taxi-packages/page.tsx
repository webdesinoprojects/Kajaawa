import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { PackageCard } from "@/features/cab-booking/components/package-card";
import { packagesHref } from "@/features/cab-booking/search";
import { RippleTile } from "@/features/tours/components/tour-card";
import { ArrowUpRightIcon } from "@/ui/icons";
import { SiteShell } from "@/features/site-chrome/components/site-shell";

export const metadata: Metadata = {
  title: "Sightseeing Taxi Packages in Meghalaya & Assam",
  description: "Ready-made sightseeing trips with a private cab, priced per cab for the whole trip.",
  // Design preview until the booking backend is live.
  robots: { index: false, follow: true },
};

/** Taxi packages of one location (the searched one, else the first) as a grid; the other locations as regions to tap. */
export default function TaxiPackagesPage({ searchParams }: PageProps<"/taxi-packages">) {
  return (
    <SiteShell section="/cars/" dockAction={null}>
      <section aria-labelledby="pk-title" className="wrap flex flex-col gap-8 pt-[calc(var(--header-h)+1.5rem)] md:pt-[calc(var(--header-h)+3rem)]">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-[0.85rem] text-moss">
            <li className="flex items-center gap-2">
              <Link href="/" className="transition-colors hover:text-ink">
                Home
              </Link>
              <span aria-hidden="true">/</span>
            </li>
            <li aria-current="page" className="text-ink">
              Taxi packages
            </li>
          </ol>
        </nav>
        <h1 id="pk-title" className="font-display text-[clamp(2.6rem,6.5vw,5.75rem)] leading-[0.92] font-bold tracking-[-0.045em]">
          Sightseeing taxi packages
        </h1>
      </section>
      <Suspense fallback={<div className="wrap pt-8"><div className="h-56 animate-pulse rounded-2xl bg-cloud" /></div>}>
        <Rows searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Rows({ searchParams }: { searchParams: PageProps<"/taxi-packages">["searchParams"] }) {
  const sp = await searchParams;
  const loc = typeof sp.loc === "string" ? sp.loc : "";
  const days = typeof sp.days === "string" ? Number(sp.days) || 0 : 0;
  const fares = await getCabFares();
  const { packages } = fares.catalog;
  const locations = fares.packageLocations();
  // One location's packages at a time (the searched one, else the first); the others are listed as regions to tap.
  const current = locations.find((l) => l.id === loc) ?? locations[0];
  const others = locations.filter((l) => l !== current);
  const chosen = current && current.id === loc && days;
  const list = current ? packages.filter((p) => p.locations.includes(current.id) && (!chosen || p.days === days)) : [];

  return (
    <>
      <div className="wrap pt-8">
        <SiteBookingBox initial={{ tab: "sightseeing", loc, days }} />
      </div>
      <div className="wrap flex flex-col gap-10 pt-16 pb-14 md:gap-12 md:pt-12 md:pb-18">
        {current ? (
          <section id="pk-results" aria-labelledby="pk-results-title" className="flex scroll-mt-[calc(var(--header-h)+1.5rem)] flex-col gap-8">
            <h2 id="pk-results-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {current.name} taxi packages
            </h2>
            {list.length ? (
              <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
                {list.map((p) => (
                  <li key={p.slug}>
                    <PackageCard pkg={p} from={packageFrom(p)} sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-moss">No {current.name} packages for that duration yet.</p>
            )}
          </section>
        ) : null}

        {others.length ? (
          <section aria-labelledby="pk-regions" className="flex flex-col gap-6">
            <h2 id="pk-regions" className="font-display text-[1.5rem] font-bold tracking-[-0.02em] md:text-title">
              Taxi packages in other places
            </h2>
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {others.map((l) => {
                const here = packages.filter((p) => p.locations.includes(l.id));
                // The location's own photo (Admin → Cab fares → Settings), else its first package's cover.
                const image = l.image || here.find((p) => p.cover)?.cover || null;
                return (
                  <li key={l.id}>
                    <Link
                      href={`${packagesHref(l.id, null)}#pk-results`}
                      className="group relative block aspect-[4/5] overflow-clip rounded-2xl bg-river sm:aspect-[3/4] lg:aspect-[4/5]"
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
    </>
  );
}
