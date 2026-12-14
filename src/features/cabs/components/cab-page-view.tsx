import { BlurImage as Image } from "@/ui/blur-image";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import type { CabIndexPage } from "@/content/cabs/schema";
import { cabPath } from "@/content/cabs/slugs";
import { home } from "@/content/home";
import { resolveSitePath } from "@/content/routes";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { CabBlocks } from "./cab-blocks";
import { SiteBookingBox } from "@/features/cab-booking/components/site-booking-box";
import { CabsOverview } from "@/features/cab-booking/components/cabs-overview";
import { OtherServices } from "@/features/cab-booking/components/other-services";
import { RouteCabOptions, RouteSummary } from "@/features/cab-booking/components/route-sections";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * /cars/ (`slug` null) and /cars/<slug>/: hero with the page's title (h1) and the
 * booking form, then the page's own article.
 */
export async function CabPageView({ page, slug }: { page: CabIndexPage; slug: string | null }) {
  const { title, blocks: body } = page;

  const [homeNav, , cabsNav] = home.nav;
  const crumbs = [homeNav, ...(slug && cabsNav ? [cabsNav] : [])].filter(Boolean);

  const fares = await getCabFares();
  const booking = fares.cabPageBooking(slug ?? "");

  return (
    <PhotoTextScope data={[page, fares.catalog]}>
    <SiteShell section="/cars/" dockAction={null} taxiLinks>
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
            <nav aria-label="Breadcrumb" className="hero-fade [--delay:100ms]">
              <ol className="flex flex-wrap items-center gap-2 label text-cloud/70">
                {crumbs.map((c) => (
                  <li key={c.href} className="flex items-center gap-2">
                    <a href={resolveSitePath(c.href)} className="hover:text-cloud">
                      {c.label}
                    </a>
                    {title ? <span aria-hidden="true">/</span> : null}
                  </li>
                ))}
                {title ? (
                  <li aria-current="page" className="text-cloud">
                    {title}
                  </li>
                ) : null}
              </ol>
            </nav>
            {title ? (
              <h1
                id="cab-title"
                className="hero-line font-display text-[clamp(2.4rem,5.4vw,5.25rem)] leading-[0.95] font-bold tracking-[-0.04em] [font-variation-settings:'opsz'_96]"
              >
                <span>{title}</span>
              </h1>
            ) : null}
          </div>

          {/* The booking box (Outstation, Sightseeing, Airport, Hourly), opened on this page's route. */}
          <div id="book" className="hero-pop scroll-mt-28 text-ink lg:col-span-12 [--delay:250ms]">
            <Suspense fallback={<div className="h-48 rounded-2xl bg-fog/90" />}>
              <SiteBookingBox initial={booking.initial} sticky />
            </Suspense>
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
          <RouteCabOptions from={booking.route.from} to={booking.route.to} quotes={fares.routeCard(booking.route)} />
        </section>
      ) : slug ? null : (
        <CabsOverview />
      )}

      <article className="wrap py-10 md:py-14">
        <CabBlocks blocks={body} />
      </article>

      {booking.route ? (
        <div className="pb-10 md:pb-14">
          <OtherServices city={booking.route.from} exclude={booking.route.id} />
        </div>
      ) : null}

      <JsonLd data={structuredData(page, slug ? cabPath(slug) : "/cars/", crumbs, title)} />
    </SiteShell>
    </PhotoTextScope>
  );
}

function structuredData(page: CabIndexPage, path: string, crumbs: { label: string; href: string }[], title: string) {
  const url = `${siteConfig.url}${path}`;
  const graph: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        ...crumbs.map((c) => ({ name: c.label, item: `${siteConfig.url}${c.href}` })),
        ...(title ? [{ name: title, item: url }] : []),
      ].map((entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry })),
    },
  ];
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
