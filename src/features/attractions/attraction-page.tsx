import type { Metadata } from "next";
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveDestinations, visitingListings } from "@/features/destinations/server/destinations.service";
import { attractionPath, destinationSectionPath, placePath } from "@/content/destinations/slugs";
import { FaqWithCallback, Nearby, WhyChoose } from "@/features/destinations/components/hub-sections";
import { attractionRowTitles, subPageContent } from "@/features/destinations/sub-page";
import { RAIL_ITEM, RAIL_SIZES } from "@/features/destinations/components/hub-stats";
import { TourCard } from "@/features/destinations/components/tour-card";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { ExperienceGallery } from "@/features/experiences/components/experience-gallery";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { CheckIcon, ClockIcon, PinIcon } from "@/ui/icons";
import { JsonLd } from "@/ui/json-ld";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { breadcrumbLd, destinationSectionTrail } from "@/features/breadcrumbs/breadcrumbs";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { sharePhoto } from "@/features/media/server/photo-text";
import { gapsOf } from "@/features/sections/components/added-sections";
import { ATTRACTION_SLOTS } from "./attraction-slots";
import { attractionAdded, attractionSeo, attractionVisit } from "@/features/attractions/server/attractions.read";
import { attractionItemSchema, attractionSeoDescription, attractionSeoTitle, attractionVisitTitle, type Attraction } from "@/content/attractions/schema";
import type { Destination } from "@/content/destinations/schema";

/** Every published attraction with its destination, for the routes' generateStaticParams. */
export async function listLiveAttractionPairs(): Promise<{ destination: string; place: string }[]> {
  return (await listLiveDestinations()).flatMap((d) => d.attractions.map((place) => ({ destination: d.slug, place })));
}

/** The destination a published attraction belongs to (its address is unique across every destination), or null. */
export async function destinationOfAttraction(place: string): Promise<string | null> {
  return (await listLiveAttractionPairs()).find((p) => p.place === place)?.destination ?? null;
}

async function load(slug: string, place: string) {
  const destination = await getDestination(slug);
  // Only under its own (main) destination: the others that list it link here, so it has one address.
  const attraction = destination?.attractions.find((a) => a.slug === place && (a.home ?? slug) === slug);
  return destination && attraction ? { destination, attraction } : null;
}

export async function attractionMetadata(slug: string, place: string): Promise<Metadata> {
  const found = await load(slug, place);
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
    openGraph: { type: "website", url: path, siteName: siteConfig.name, title, description, images: [await sharePhoto(share.src, share.alt)], locale: "en_US" },
  };
}

/**
 * One attraction: breadcrumb, title, photo gallery, about, visitor facts, tips,
 * the tours and experiences that visit it, other places nearby, FAQ.
 */
export async function AttractionPage({
  destinationSlug,
  place,
  preview,
}: {
  destinationSlug: string;
  place: string;
  /** The admin's live preview (24 Dec 2026): the attraction as typed, not saved yet. */
  preview?: { destination: Destination; attraction: Attraction };
}) {
  const found = preview ? { destination: preview.destination, attraction: attractionItemSchema.parse(preview.attraction) } : await load(destinationSlug, place);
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
  const visit = preview ? { title: preview.attraction.visitTitle, order: preview.attraction.visitOrder } : await attractionVisit(slug, a.slug);
  // The sections staff added in each gap (30 Dec 2026).
  const gap = gapsOf(preview ? preview.attraction.added : await attractionAdded(slug, a.slug), ATTRACTION_SLOTS, { className: "pt-12 md:pt-16" });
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
    <SiteShell section="" enquiry={false}>
      <div className="wrap flex flex-col gap-2 pt-[calc(var(--header-h)+0.5rem)]">
        <Breadcrumbs
          trail={trail}
          current={a.name}
        />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[clamp(1.9rem,3.8vw,3.5rem)] leading-[0.95] font-bold tracking-[-0.04em]">{a.name}</h1>
          {/* The typed place only, with a pin (client request, 31 Dec 2026; the destination's name followed it before). */}
          {a.place.trim() ? (
            <p className="flex items-start gap-1.5 text-[1rem] text-moss">
              <PinIcon className="mt-[0.2em] shrink-0 text-[1.1em] text-mandarin" />
              {a.place}
            </p>
          ) : null}
        </div>
      </div>

      <ExperienceGallery photos={[a.image, ...a.images]} title={a.name} compact />
      {gap("photos")}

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
      {gap("details")}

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

      {gap("visits")}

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
              <Link key={o.slug} href={placePath(slug, o)} draggable={false} className="group flex w-[56vw] max-w-[15rem] shrink-0 snap-start flex-col gap-2.5 sm:w-[15rem]">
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

      {gap("others")}

      {/* The Attractions page's own questions and box, else the main page's. */}
      <FaqWithCallback title={rows.placeFaqs} faqs={places.faqs} callback={places.callback} />

      {/* A destination's card opens its Attractions page, as on the Attractions page. */}
      <Nearby nearby={places.nearby} title={places.titles.nearby} />

      <WhyChoose why={places.why} title={places.titles.why} />
      {gap("end", "py-12 md:py-16")}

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
