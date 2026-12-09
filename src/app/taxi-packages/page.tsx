import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { PackageCard } from "@/features/cab-booking/components/package-card";
import { packagesHref } from "@/features/cab-booking/search";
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
      <div className="wrap flex flex-col gap-16 pt-16 pb-24 md:gap-20 md:pt-20 md:pb-32">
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
            <h2 id="pk-regions" className="font-display text-[1.5rem] font-bold tracking-[-0.02em]">
              Taxi packages in other places
            </h2>
            <ul className="flex flex-wrap gap-2">
              {others.map((l) => (
                <li key={l.id}>
                  <Link
                    href={`${packagesHref(l.id, null)}#pk-results`}
                    className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-fog px-4 py-2.5 font-medium transition-colors hover:border-river hover:text-river"
                  >
                    {l.name}
                    <span className="text-[0.8rem] text-moss">{packages.filter((p) => p.locations.includes(l.id)).length}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
