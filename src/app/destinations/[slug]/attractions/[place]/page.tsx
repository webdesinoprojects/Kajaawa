import type { Metadata } from "next";
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinations, visitingListings } from "@/features/destinations/server/destinations.service";
import { attractionPath, destinationSectionPath } from "@/content/destinations/slugs";
import { FaqWithCallback, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { attractionRowTitles, subPageContent } from "@/features/destinations/sub-page";
import { RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { ExperienceGallery } from "@/features/experiences/components/experience-gallery";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { CheckIcon, ClockIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { breadcrumbLd, destinationSectionTrail } from "@/features/breadcrumbs/breadcrumbs";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { sharePhoto } from "@/features/media/server/photo-text";
import { attractionSeo, attractionVisit } from "@/features/attractions/server/attractions.read";
import { attractionSeoDescription, attractionSeoTitle, attractionVisitTitle } from "@/content/attractions/schema";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The whole page is static, and an address that has no fresh copy (one published after
 * the build, or one whose data an admin save just expired) waits for its page to be
 * generated. Without this, Next serves the route's generic shell filled from data
 * captured at build time while it regenerates in the background, so the first visitor
 * after a save sees the old content (see plan.md, 7 Dec 2026, stale content).
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await listLiveDestinations()).flatMap((d) => d.attractions.map((place) => ({ slug: d.slug, place })));
}

async function load(params: PageProps<"/destinations/[slug]/attractions/[place]">["params"]) {
  const { slug, place } = await params;
  const destination = await getDestination(slug);
  const attraction = destination?.attractions.find((a) => a.slug === place);
  return destination && attraction ? { destination, attraction } : null;
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/attractions/[place]">): Promise<Metadata> {
  const found = await load(params);
  if (!found) return {};
  const { destination, attraction } = found;
  const path = attractionPath(destination.slug, attraction.slug);
  // Its own Google texts and share photo (Admin → Attractions → Search engines, 16 Dec 2026);
  // each left empty stays automatic, as before.
  const seo = await attractionSeo(destination.slug, attraction.slug);
  const title = seo.title || attractionSeoTitle(attraction);
  const description = seo.description || attractionSeoDescription(attraction);
  const share = seo.image ?? attraction.image;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real attractions.
    robots: { index: false, follow: true },
    openGraph: { type: "website", url: path, siteName: siteConfig.name, title, description, images: [await sharePhoto(share.src, share.alt)], locale: "en_US" },
  };
}

/**
 * One attraction: breadcrumb, title, photo gallery, about, visitor facts, tips,
 * the tours and experiences that visit it, other places nearby, FAQ.
 */
export default async function AttractionPage({ params }: PageProps<"/destinations/[slug]/attractions/[place]">) {
  const found = await load(params);
  if (!found) notFound();
  const { destination, attraction: a } = found;
  const { name, slug } = destination;
  const d = a.details;
  const placesHref = destinationSectionPath(slug, "attractions");
  // Home > Destinations > Delhi > Places to Visit (15 Dec 2026).
  const trail = destinationSectionTrail({ slug, name }, "attractions");
  // The Attractions page's content: its FAQs, callback box, nearby cards and reasons show
  // here too (Phase 4, 14 Dec 2026); each falls back to the main page's.
  const places = subPageContent(destination, "attractions");
  const rows = attractionRowTitles(name, destination.attractionsPage.rows);

  // The tours and experiences whose itinerary days pick it, in the order arranged on it (16 Dec 2026).
  const visit = await attractionVisit(slug, a.slug);
  const visiting = await visitingListings(a.slug, visit.order);
  // Other places: same area first, then the rest.
  const others = [...destination.attractions.filter((o) => o.slug !== a.slug && o.place === a.place), ...destination.attractions.filter((o) => o.slug !== a.slug && o.place !== a.place)];

  const facts = d
    ? [
        { label: "Timings", value: d.timings },
        { label: "Entry fee", value: d.entry },
        { label: "Best time to visit", value: d.bestTime },
        { label: "Time needed", value: d.duration },
        { label: "From Shillong", value: d.fromShillong },
      ].filter((f): f is { label: string; value: string } => Boolean(f.value))
    : [];

  return (
    <PhotoTextScope data={found}>
    <SiteShell section="/destinations/" enquiry={false}>
      <div className="wrap flex flex-col gap-4 pt-[calc(var(--header-h)+1rem)] md:pt-[calc(var(--header-h)+2rem)]">
        <Breadcrumbs
          trail={trail}
          current={a.name}
          listClassName="flex flex-wrap items-center gap-2 text-[0.9rem] text-moss"
          linkClassName="text-ink transition-colors hover:text-river"
          currentClassName="truncate"
        />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[clamp(2.2rem,5vw,4.25rem)] leading-[0.95] font-bold tracking-[-0.04em]">{a.name}</h1>
          <p className="text-[1rem] text-moss">
            {a.place}, {name}
          </p>
        </div>
      </div>

      <ExperienceGallery photos={[a.image, ...a.images]} title={a.name} compact />

      <div className="wrap grid gap-12 pt-12 md:pt-16 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col gap-12 lg:col-span-8">
          <section aria-labelledby="about-title" className="flex flex-col gap-4">
            <h2 id="about-title" className="font-display text-[1.7rem] font-bold tracking-[-0.02em]">
              About {a.name}
            </h2>
            {(d?.about ?? [a.text]).map((p) => (
              <p key={p} className="max-w-[68ch] leading-relaxed text-ink/85">
                {p}
              </p>
            ))}
          </section>

          {d?.tips.length ? (
            <section aria-labelledby="tips-title" className="flex flex-col gap-4">
              <h2 id="tips-title" className="font-display text-[1.7rem] font-bold tracking-[-0.02em]">
                Tips for your visit
              </h2>
              <ul className="flex flex-col gap-3">
                {d.tips.map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-jade text-[0.65rem] text-river-deep">
                      <CheckIcon />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* Visitor facts. */}
        {facts.length ? (
          <aside aria-label="Visitor information" className="lg:col-span-4">
            <dl className="flex flex-col gap-0 rounded-xl bg-cloud p-5 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
              <span className="flex items-center gap-2 pb-3 font-display text-[1.1rem] font-semibold">
                <ClockIcon />
                Plan your visit
              </span>
              {facts.map((f) => (
                <div key={f.label} className="flex items-baseline justify-between gap-4 border-t border-ink/10 py-3">
                  <dt className="text-[0.88rem] text-moss">{f.label}</dt>
                  <dd className="text-right font-medium">{f.value}</dd>
                </div>
              ))}
              <a href="#enquiry" className="mt-2 inline-flex items-center justify-center rounded-xl bg-mandarin px-5 py-3 font-display font-semibold text-ink transition-transform hover:-translate-y-px">
                Plan a trip here
              </a>
            </dl>
          </aside>
        ) : null}
      </div>

      {visiting.length ? (
        <section className="pt-12 md:pt-16">
          <Rail label={`Tours that visit ${a.name}`} heading={{ id: "visit-title", title: visit.title || attractionVisitTitle(a) }}>
            {visiting.map((l) => (
              <div key={l.id} className={RAIL_ITEM}>
                <TourCard listing={l} sizes={RAIL_SIZES} />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {others.length ? (
        <section className="pt-12 md:pt-16">
          <Rail
            label={rows.morePlaces}
            heading={{
              id: "more-places-title",
              title: rows.morePlaces,
              action: (
                <Link href={placesHref} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
                  See all
                </Link>
              ),
            }}
          >
            {others.map((o) => (
              <Link key={o.slug} href={attractionPath(slug, o.slug)} draggable={false} className="group flex w-[56vw] max-w-[15rem] shrink-0 snap-start flex-col gap-2.5 sm:w-[15rem]">
                <span className="relative block aspect-square overflow-hidden rounded-xl bg-cloud">
                  <Image src={o.image.src} alt="" fill sizes="(min-width: 640px) 480px, 90vw" draggable={false} className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]" />
                </span>
                <span className="line-clamp-2 min-h-[2lh] font-display text-[1rem] leading-snug font-semibold">{o.name}</span>
                <span className="truncate text-[0.85rem] text-mandarin">{o.place}</span>
              </Link>
            ))}
          </Rail>
        </section>
      ) : null}

      {/* The Attractions page's own questions and box, else the main page's. */}
      <FaqWithCallback title={rows.placeFaqs} faqs={places.faqs} callback={places.callback} />

      {/* A destination's card opens its Attractions page, as on the Attractions page. */}
      <Nearby nearby={places.nearby} title={places.titles.nearby} />

      <WhyChoose why={places.why} title={places.titles.why} />

      <EnquiryDialog title="Plan a trip">
        <EnquirySection title="Plan a trip" inDialog />
      </EnquiryDialog>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            breadcrumbLd(trail, { label: a.name, url: `${siteConfig.url}${attractionPath(slug, a.slug)}` }),
            { "@type": "TouristAttraction", name: a.name, description: d?.about[0] ?? a.text, image: new URL(a.image.src, siteConfig.url).href, url: `${siteConfig.url}${attractionPath(slug, a.slug)}` },
          ],
        }}
      />
    </SiteShell>
    </PhotoTextScope>
  );
}
