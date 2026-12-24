import { BlurImage as Image } from "@/ui/blur-image";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { CARS_LOCATIONS_TITLE, CARS_SECTION_TITLES, type CabIndexPage } from "@/content/cabs/schema";
import { CabLocationsSection } from "./cab-locations";
import { cabPath } from "@/content/cabs/slugs";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { Breadcrumbs } from "@/ui/breadcrumbs";
import { breadcrumbLd, CARS_CRUMB, carsTrail, type Crumb } from "@/features/breadcrumbs/breadcrumbs";
import { CabBlocks } from "./cab-blocks";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { CabsOverview } from "@/features/cab-booking/components/cabs-overview";
import { OtherCabs } from "./other-cabs";
import { RouteCabOptions, RouteSummary } from "@/features/cab-booking/components/route-sections";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { ExperienceReviews } from "@/features/experiences/components/experience-reviews";
import { getPageReviews } from "@/features/reviews/server/reviews.service";

/**
 * /cars/ (`slug` null) and /cars/<slug>/: hero with the page's title (h1) and the
 * booking form, then the page's own article.
 */
/** What the view reads of either page: the /cars/ page's own parts (section titles, locations) are optional. */
type ViewPage = Omit<CabIndexPage, "cabLocations"> & Partial<Pick<CabIndexPage, "cabLocations">>;

export async function CabPageView({
  page,
  slug,
  destinations = [],
  locations = [],
}: {
  page: ViewPage;
  slug: string | null;
  destinations?: readonly string[];
  /** A cab page's location ticks, for "More cabs in …" (19 Dec 2026). */
  locations?: readonly string[];
}) {
  const { title, blocks: body } = page;

  // Home > Cars, and Home > Cars > <title> on a route page (client's list, 15 Dec 2026).
  const crumbs = carsTrail(Boolean(slug));
  const current = slug ? title : CARS_CRUMB.label;

  // A cab page's own "Book online" (21 Dec 2026). With the site-wide "Book cabs online" off, the
  // search box stays (it shows the fares) and choosing a cab sends a query.
  const online = !slug || !("onlineBooking" in page) || page.onlineBooking !== false;
  const fares = await getCabFares();
  const booking = fares.cabPageBooking(slug ?? "");
  // Reviews come from Admin → Reviews (17 Dec 2026); /cars/ itself has none.
  const reviews = slug ? await getPageReviews("cab", slug) : [];

  return (
    <PhotoTextScope data={[page, fares.catalog]}>
    <SiteShell section={slug ? "" : "/cars/"} dockAction={null} taxiLinks={page.taxiLinks ?? true}>
      <section aria-labelledby={title ? "cab-title" : undefined} className="wrap pt-[calc(var(--header-h)+1.5rem)] md:pt-[calc(var(--header-h)+2.5rem)]">
        {/* Inset "window" (like the homepage panorama) so the header always sits on the light page. */}
        <div className={`relative isolate rounded-tl-[2.5rem] rounded-br-[2.5rem] bg-river-deep px-5 py-10 sm:px-8 md:px-12 md:py-10`}>
        {page.heroImage ? (
          <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-clip rounded-tl-[2.5rem] rounded-br-[2.5rem]">
            <div data-speed="0.12" className="absolute -inset-y-[10%] inset-x-0">
              <Image src={page.heroImage} alt="" fill preload sizes="100vw" className="object-cover" />
            </div>
            <div className="absolute inset-0 bg-[linear-gradient(100deg,rgb(8_44_41/0.92)_0%,rgb(8_44_41/0.72)_45%,rgb(8_44_41/0.35)_100%)]" />
          </div>
        ) : null}

        <div className="grid items-end gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col gap-6 text-cloud lg:col-span-12">
            <Breadcrumbs
              trail={crumbs}
              current={current}
              className="hero-fade [--delay:100ms]"
              listClassName="flex flex-wrap items-center gap-2 label text-cloud/70"
              linkClassName="hover:text-cloud"
              currentClassName="text-cloud"
            />
            {title ? (
              <h1
                id="cab-title"
                className="hero-line font-display text-[clamp(1.9rem,3.8vw,3.5rem)] leading-[0.95] font-bold tracking-[-0.04em] [font-variation-settings:'opsz'_96]"
              >
                <span>{title}</span>
              </h1>
            ) : null}
          </div>

          {/* The booking box (Outstation, Sightseeing, Airport, Hourly), opened on this page's route. */}
          <div id="book" className="hero-pop scroll-mt-28 text-ink lg:col-span-12 [--delay:250ms]">
            {online ? (
              <Suspense fallback={<div className="h-48 rounded-2xl bg-fog/90" />}>
                <SiteBookingBox initial={booking.initial} />
              </Suspense>
            ) : (
              // "Book online" off for this page (21 Dec 2026): queries only, through the enquiry popup.
              <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-fog p-5 shadow-[0_30px_80px_-40px_rgb(8_44_41/0.45)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="flex flex-col gap-1">
                  <p className="font-display text-[1.25rem] font-bold tracking-[-0.02em]">Get a quote for this trip</p>
                  <p className="text-[0.95rem] text-moss">Tell us your dates and the cab you need. We&apos;ll reply with the fare and confirm by phone or WhatsApp.</p>
                </div>
                <a href="#enquiry" className="inline-flex shrink-0 items-center justify-center rounded-full bg-mandarin px-6 py-3 font-display font-semibold text-ink transition-transform hover:-translate-y-px">
                  Send query
                </a>
              </div>
            )}
          </div>
        </div>
        </div>
      </section>

      {/* The old page's feature strip (Clean & Maintained Cars …) is left out at the client's request. */}

      {booking.route ? (
        <section aria-labelledby="fares-title" className="wrap flex flex-col gap-8 pt-14 md:pt-12">
          <RouteSummary distanceKm={booking.route.distanceKm} duration={booking.route.duration} from={Math.min(...booking.route.fares.map((f) => f.oneWay))} />
          <h2 id="fares-title" className="font-display text-title font-bold tracking-[-0.03em]">
            {booking.route.from} to {booking.route.to} taxi fare & cab options
          </h2>
          <RouteCabOptions from={booking.route.from} to={booking.route.to} quotes={fares.routeCard(booking.route)} queryOnly={!online || !fares.settings.onlineBooking} />
        </section>
      ) : slug ? null : (
        <>
        {/* The cab locations and their cab pages (client request, 19 Dec 2026); hidden when no cab page ticks one. */}
        <CabLocationsSection locations={page.cabLocations ?? []} title={page.locationsTitle || CARS_LOCATIONS_TITLE} />
        {/* /cars/: its own section titles where typed (Cars page editor, 19 Dec 2026), else the standard ones. */}
        <CabsOverview
          titles={{
            outstation: page.sectionTitles?.outstation || CARS_SECTION_TITLES.outstation,
            packages: page.sectionTitles?.packages || CARS_SECTION_TITLES.packages,
            transfers: page.sectionTitles?.transfers || CARS_SECTION_TITLES.transfers,
            hourly: page.sectionTitles?.hourly || CARS_SECTION_TITLES.hourly,
          }}
        />
        </>
      )}

      <article className="wrap py-10 md:py-14">
        <CabBlocks blocks={body} />
      </article>

      {/* After the article, before "Other taxi services" (client's placement, 17 Dec 2026); hidden when there are none. */}
      {reviews.length ? (
        <div className="wrap pb-10 md:pb-14">
          <ExperienceReviews reviews={reviews} />
        </div>
      ) : null}

      {/* The other cab pages of the destination(s) this one ticks (17 Dec 2026). */}
      {slug ? <OtherCabs slug={slug} destinations={destinations} locations={locations} /> : null}

      <JsonLd data={structuredData(page, slug ? cabPath(slug) : "/cars/", crumbs, current)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

function structuredData(page: ViewPage, path: string, crumbs: Crumb[], current: string) {
  const url = `${siteConfig.url}${path}`;
  const graph: object[] = [breadcrumbLd(crumbs, { label: current, url })];
  const faqs = page.blocks.flatMap((b) => (b.type === "faq" ? b.items : []));
  if (faqs.length) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: faqs.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.answer.map((r) => r.text).join("") },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
