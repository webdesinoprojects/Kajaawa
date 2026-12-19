import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCabFares, listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { durationBadge, PackageCard } from "@/features/cab-booking/components/package-card";
import { PackageBooking } from "@/features/cab-booking/components/package-booking";
import { PackageGallery } from "@/features/cab-booking/components/package-gallery";
import { packagePath } from "@/features/cab-booking/search";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { breadcrumbLd, packageTrail } from "@/features/breadcrumbs/breadcrumbs";
import { siteConfig } from "@/config/site";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { JsonLd } from "@/ui/json-ld";
import { CheckIcon, CrossIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { ExperienceReviews } from "@/features/experiences/components/experience-reviews";
import { getPageReviews } from "@/features/reviews/server/reviews.service";
import { sharePhoto } from "@/features/media/server/photo-text";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

export async function generateStaticParams() {
  return (await listLivePackageSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/taxi-packages/[slug]">): Promise<Metadata> {
  const p = (await getCabFares()).packageBySlug((await params).slug);
  if (!p) return {};
  // Its "Search engines" section (19 Dec 2026); empty parts stay automatic. `seo` can be missing
  // in fare data cached before that change, so read it carefully.
  const seo = p.seo as typeof p.seo | undefined;
  const title = seo?.title?.trim() || `${p.title} Taxi Package`;
  return {
    title,
    description: p.excerpt,
    alternates: { canonical: packagePath(p.slug) },
    // Design preview until the booking backend is live.
    robots: { index: false, follow: true },
    openGraph: { type: "website", url: packagePath(p.slug), title, description: p.excerpt, images: [await sharePhoto(seo?.image || p.cover)] },
  };
}

/** One sightseeing taxi package: photos, cab choice, about, itinerary, inclusions, booking card, more packages. */
export default async function TaxiPackagePage({ params }: PageProps<"/taxi-packages/[slug]">) {
  const fares = await getCabFares();
  const p = fares.packageBySlug((await params).slug);
  if (!p) notFound();

  const options = fares.packageOptions(p);
  const more = fares.catalog.packages.filter((o) => o.slug !== p.slug && o.locations.some((l) => p.locations.includes(l)));
  const home = fares.locationName(p.locations[0]!);
  // Home > Destinations > Delhi > Taxi Packages, from the destination picked on the package (15 Dec 2026).
  const trail = await packageTrail(p.destination);
  // Reviews come from Admin → Reviews (17 Dec 2026).
  const reviews = await getPageReviews("taxi", p.slug);

  return (
    <PhotoTextScope data={p}>
    <SiteShell section="/cars/" dockAction={null}>
      <div className="wrap flex flex-col gap-8 pt-[calc(var(--header-h)+1.5rem)] md:pt-[calc(var(--header-h)+2.5rem)]">
        <Breadcrumbs trail={trail} current={p.title} />

        <div className="flex flex-col gap-4">
          <h1 className="font-display text-[clamp(2.2rem,5vw,4.25rem)] leading-[0.95] font-bold tracking-[-0.04em]">{p.title}</h1>
          <ul className="flex flex-wrap gap-2 text-[0.88rem]">
            <li className="rounded-full bg-ink px-3 py-1 font-mono font-semibold text-fog">{durationBadge(p)}</li>
            <li className="rounded-full border border-ink/15 px-3 py-1">Pickup: {p.start}</li>
            <li className="rounded-full border border-ink/15 px-3 py-1">Drop: {p.end}</li>
          </ul>
        </div>

        <PackageGallery title={p.title} photos={p.gallery.length ? p.gallery : [p.cover]} />

        <div className="pt-4">
          <PackageBooking slug={p.slug} title={p.title} badge={durationBadge(p)} start={p.start} options={options} settings={fares.settings} onlineBooking={p.onlineBooking}>
            <section aria-labelledby="about-title" className="flex flex-col gap-4">
              <h2 id="about-title" className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">
                About this package
              </h2>
              {p.about.map((t) => (
                <p key={t} className="max-w-[68ch] leading-relaxed text-ink/85">
                  {t}
                </p>
              ))}
              <p className="text-[0.92rem] text-moss">Places covered: {p.places.join(" › ")}</p>
            </section>

            <section aria-labelledby="itin-title" className="flex flex-col gap-4">
              <h2 id="itin-title" className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">
                Itinerary
              </h2>
              <ol className="flex flex-col">
                {p.itinerary.map((d, i) => (
                  <li key={d.title}>
                    <details open={i === 0} className="group border-t border-ink/12 last:border-b">
                      <summary className="flex cursor-pointer list-none items-center gap-4 py-4 [&::-webkit-details-marker]:hidden">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-river font-mono text-[0.8rem] font-semibold text-jade">D{i + 1}</span>
                        <span className="flex-1 font-display text-[1.05rem] font-semibold">{d.title}</span>
                        <span aria-hidden="true" className="relative grid size-8 place-items-center rounded-full border border-ink/20">
                          <span className="absolute h-px w-3 bg-current" />
                          <span className="absolute h-3 w-px bg-current transition-transform duration-300 group-open:rotate-90" />
                        </span>
                      </summary>
                      <p className="max-w-[64ch] pb-5 pl-14 leading-relaxed text-ink/85">{d.text}</p>
                    </details>
                  </li>
                ))}
              </ol>
            </section>

            <section className="grid gap-8 sm:grid-cols-2">
              <div className="flex flex-col gap-4">
                <h2 className="font-display text-[1.3rem] font-bold tracking-[-0.02em]">Included</h2>
                <ul className="flex flex-col gap-3">
                  {p.inclusions.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-jade text-[0.65rem] text-river-deep">
                        <CheckIcon />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-4">
                <h2 className="font-display text-[1.3rem] font-bold tracking-[-0.02em]">Not included</h2>
                <ul className="flex flex-col gap-3">
                  {p.exclusions.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-mandarin/20 text-[0.65rem] text-mandarin">
                        <CrossIcon />
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {p.notes.length ? (
              <section aria-labelledby="note-title" className="flex flex-col gap-4">
                <h2 id="note-title" className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">
                  Please note
                </h2>
                <dl className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-cloud p-5 md:p-6">
                  {p.notes.map((n, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      <dt className="font-display text-[1.08rem] font-bold tracking-[-0.01em]">{n.heading}</dt>
                      <dd className="max-w-[65ch] leading-relaxed whitespace-pre-line text-moss">{n.text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
          </PackageBooking>
        </div>

        {/* After What's included and Please note, before "More … packages" (client's placement, 17 Dec 2026); hidden when there are none. */}
        {reviews.length ? <ExperienceReviews reviews={reviews} /> : null}
      </div>

      {more.length ? (
        <section aria-labelledby="more-title" className="flex flex-col gap-8 pt-14 pb-14 md:pt-18 md:pb-18">
          <div className="wrap">
            <h2 id="more-title" className="font-display text-title font-bold tracking-[-0.03em]">
              More {home} packages
            </h2>
          </div>
          <Rail label={`More ${home} packages`}>
            {more.map((o) => (
              <div key={o.slug} className="w-[41vw] max-w-[12rem] shrink-0 snap-start sm:w-[17.5rem] sm:max-w-none">
                <PackageCard pkg={o} from={packageFrom(o)} />
              </div>
            ))}
          </Rail>
        </section>
      ) : (
        <div className="pb-14" />
      )}
      {/* The same trail as the visible one, for Google. */}
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [breadcrumbLd(trail, { label: p.title, url: `${siteConfig.url}${packagePath(p.slug)}` })] }} />
    </SiteShell>
    </PhotoTextScope>
  );
}
