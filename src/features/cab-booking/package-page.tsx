import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { packageFrom } from "@/features/cab-booking/server/fare-engine";
import { durationBadge, PackageCard } from "@/features/cab-booking/components/package-card";
import { PackageBooking } from "@/features/cab-booking/components/package-booking";
import { PackageGallery } from "@/features/cab-booking/components/package-gallery";
import { packagePath, placeId } from "@/features/cab-booking/search";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { breadcrumbLd, packageTrail } from "@/features/breadcrumbs/breadcrumbs";
import { FULL_WIDTH, gapsOf, IN_COLUMN } from "@/features/sections/components/added-sections";
import { TAXI_PACKAGE_SLOTS } from "./package-slots";
import { siteConfig } from "@/config/site";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { JsonLd } from "@/ui/json-ld";
import { CheckIcon, CrossIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { ScrollRow } from "@/ui/scroll-row";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { ExperienceReviews } from "@/features/experiences/components/experience-reviews";
import { getPageReviews } from "@/features/reviews/server/reviews.service";
import { sharePhoto } from "@/features/media/server/photo-text";

/**
 * One taxi package's page. The earlier ones live at /taxi-packages/<slug>/; those added since
 * 21 Dec 2026 (address with its code, "5-days-delhi-tp101") at /cars/<slug>/ (packagePath).
 */
export async function packageMetadata(slug: string): Promise<Metadata> {
  const p = (await getCabFares()).packageBySlug(slug);
  if (!p) return {};
  // Its "Search engines" section (19 Dec 2026); empty parts stay automatic. `seo` can be missing
  // in fare data cached before that change, so read it carefully.
  const seo = p.seo as typeof p.seo | undefined;
  const title = seo?.title?.trim() || `${p.title} Taxi Package`;
  return {
    title,
    description: p.excerpt,
    alternates: { canonical: packagePath(p.slug) },
    openGraph: { type: "website", url: packagePath(p.slug), title, description: p.excerpt, images: [await sharePhoto(seo?.image || p.cover)] },
  };
}

/** One sightseeing taxi package: photos, cab choice, about, itinerary, inclusions, booking card, more packages. */
export async function TaxiPackagePage({ slug }: { slug: string }) {
  const fares = await getCabFares();
  const p = fares.packageBySlug(slug);
  if (!p) notFound();

  const options = fares.packageOptions(p);
  // The other packages of its pickup city (26 Dec 2026).
  const home = fares.placeOf(p);
  const more = fares.packagesIn(placeId(home)).filter((o) => o.slug !== p.slug);
  // Home > Destinations > Delhi > Cabs, from its first published destination (26 Dec 2026).
  const trail = await packageTrail(p.destinations);
  // Reviews come from Admin → Reviews (17 Dec 2026).
  const reviews = await getPageReviews("taxi", p.slug);
  // The sections staff added in each gap (30 Dec 2026); beside the booking box, as wide as the text.
  const gap = gapsOf(p.added, TAXI_PACKAGE_SLOTS, { className: IN_COLUMN });

  return (
    <PhotoTextScope data={p}>
    <SiteShell section="" dockAction={null}>
      <div className="wrap flex flex-col gap-8">
        {/* Title to photos in the first screen, as on a tour (24 Dec 2026). */}
        <div className="flex flex-col gap-3 pt-[calc(var(--header-h)+0.5rem)] md:max-h-[max(calc(100svh-5.5rem),34rem)]">
        <Breadcrumbs trail={trail} current={p.title} />

        <div className="flex shrink-0 flex-col gap-3">
          <h1 className="font-display text-[clamp(1.9rem,3.8vw,3.5rem)] leading-[0.95] font-bold tracking-[-0.04em]">{p.title}</h1>
          {/* Always one line; it scrolls sideways when it doesn't fit (client request, 31 Dec 2026). */}
          <ScrollRow label="Package details" count={3} className="-mx-(--gutter-x) gap-2 px-(--gutter-x) text-[0.88rem] md:mx-0 md:px-0">
            {[durationBadge(p), `Pickup: ${p.start}`, `Drop: ${p.end}`].map((text, i) => (
              <li key={i} className="rounded-full border border-ink/15 px-3 py-1">
                {text}
              </li>
            ))}
          </ScrollRow>
        </div>

        <PackageGallery title={p.title} photos={p.gallery.length ? p.gallery : [p.cover]} />
        </div>
        {gap("photos", `${FULL_WIDTH} pt-4`)}

        <div className="pt-4">
          <PackageBooking slug={p.slug} title={p.title} badge={durationBadge(p)} start={p.start} options={options} settings={fares.settings} onlineBooking={p.onlineBooking}>
            {gap("prices")}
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
            {gap("about")}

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
            {gap("days")}

            <section id="included" className="grid scroll-mt-32 gap-8 sm:grid-cols-2">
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
            {gap("included")}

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
            {gap("note")}
          </PackageBooking>
        </div>

        {/* After What's included and Please note, before "More … packages" (client's placement, 17 Dec 2026); hidden when there are none. */}
        {reviews.length ? <ExperienceReviews reviews={reviews} /> : null}
        {gap("reviews", `${FULL_WIDTH} pt-6`)}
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
      {gap("end", "pb-14 md:pb-18")}
      {/* The same trail as the visible one, for Google. */}
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [breadcrumbLd(trail, { label: p.title, url: `${siteConfig.url}${packagePath(p.slug)}` })] }} />
    </SiteShell>
    </PhotoTextScope>
  );
}
