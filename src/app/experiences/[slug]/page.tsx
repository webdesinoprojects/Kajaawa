import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import type { Experience } from "@/content/experiences/schema";
import { destinationPathForRegion } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { resolveSitePath } from "@/content/routes";
import { listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { ExperienceCard } from "@/features/experiences/components/experience-card";
import { fromPrice } from "@/features/experiences/pricing";
import { getExperience, getExperienceCards, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { ExperienceGallery } from "@/features/experiences/components/experience-gallery";
import { ExperienceHero } from "@/features/experiences/components/experience-hero";
import { ExperienceReviews } from "@/features/experiences/components/experience-reviews";
import { ExperienceFaq, GoodToKnow, Inclusions, KeyFacts, Overview } from "@/features/experiences/components/experience-sections";
import { BookingDockButton } from "@/features/experiences/components/booking-dock-button";
import { PackagePicker } from "@/features/experiences/components/package-picker";
import { PriceTicket } from "@/features/experiences/components/price-ticket";
import { SelectionSummary } from "@/features/experiences/components/selection-summary";
import { SectionNav, type SectionLink } from "@/features/experiences/components/section-nav";
import { StickyTicket } from "@/features/experiences/components/sticky-ticket";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { Rail } from "@/ui/rail";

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

/** Published experiences are built ahead; ones published later render on their first visit. */
export async function generateStaticParams() {
  return (await listLiveExperienceSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/experiences/[slug]">): Promise<Metadata> {
  const experience = await getExperience((await params).slug);
  if (!experience) return {};
  const path = experiencePath(experience.slug);
  return {
    title: experience.seo.title,
    description: experience.seo.description,
    alternates: { canonical: path },
    // Sample content until the admin dashboard publishes real experiences.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title: experience.seo.title,
      description: experience.seo.description,
      ...(experience.gallery[0] && { images: [{ url: experience.gallery[0].src }] }),
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ExperiencePage({ params }: PageProps<"/experiences/[slug]">) {
  const experience = await getExperience((await params).slug);
  if (!experience) notFound();

  const related = await getExperienceCards(experience.related.filter((s) => s !== experience.slug));
  const crumbs = [
    { label: "Home", href: "/" },
    // The region's hub once it is published, else the tours archive.
    { label: experience.location.region, href: destinationPathForRegion(experience.location.region, await listLiveDestinationSlugs()) ?? "/tours/" },
  ];
  const tagGroups = experience.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));

  return (
    <SiteShell section="/destinations/" dockAction={<BookingDockButton />} enquiry={false}>
      <ExperienceHero experience={experience} crumbs={crumbs} />
      <ExperienceGallery photos={experience.gallery} title={experience.title} />
      <KeyFacts facts={experience.facts} />
      <SectionNav links={sectionLinks(experience)} />

      {/*
        Price ticket: desktop only (lg up), pinned in a right-hand column for the whole
        content (overview → FAQ). Once a package
        is picked the ticket shows it, with "Book now".
      */}
      <div className="relative">
        <StickyTicket>
          <PriceTicket from={fromPrice(experience)} packageCount={experience.packages.length} />
        </StickyTicket>

        <div className="wrap py-16 md:py-24 lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="min-w-0 lg:col-span-7">
            <Overview experience={experience} />
          </div>
        </div>

        <PackagePicker experienceSlug={experience.slug} experienceTitle={experience.title} packages={experience.packages} />

        <div className="wrap py-20 md:py-28 lg:grid lg:grid-cols-12 lg:gap-10">
          <div className="flex min-w-0 flex-col gap-20 md:gap-28 lg:col-span-7">
            <Inclusions includes={experience.includes} excludes={experience.excludes} />
            <GoodToKnow experience={experience} />
            <ExperienceReviews rating={experience.rating} reviews={experience.reviews} />
            <ExperienceFaq faqs={experience.faqs} />
          </div>
        </div>
      </div>

      {related.length ? (
        <section aria-labelledby="related-title" className="flex flex-col gap-10 bg-cloud py-20 md:py-28">
          <Rail label="Related experiences" heading={{ id: "related-title", title: "You might also like" }}>
            {related.map((card) => (
              <div key={card.slug} className="w-[58vw] max-w-[16rem] shrink-0 snap-start sm:w-[16rem]">
                <ExperienceCard card={card} sizes="(min-width: 640px) 256px, 58vw" />
              </div>
            ))}
          </Rail>
        </section>
      ) : null}

      {tagGroups.length ? (
        <div className="wrap py-20 md:py-24">
          <TagGroups groups={tagGroups} />
        </div>
      ) : null}

      {/* The enquiry form opens as a popup from "Book now", "Request to book" and "Send Enquiry". */}
      <EnquiryDialog title="Request to book">
        <EnquirySection
          title="Request to book"
          inDialog
          summary={<SelectionSummary experienceTitle={experience.title} from={fromPrice(experience)} />}
        />
      </EnquiryDialog>

      <JsonLd data={structuredData(experience, crumbs)} />
    </SiteShell>
  );
}

/** Only sections this experience actually has. */
function sectionLinks(e: Experience): SectionLink[] {
  const links: (SectionLink | false)[] = [
    { id: "overview", label: "Overview" },
    { id: "packages", label: "Packages" },
    { id: "itinerary", label: "Itinerary" },
    e.packages.some((p) => p.hotels.length > 0) && { id: "stays", label: "Stays" },
    (e.includes.length > 0 || e.excludes.length > 0) && { id: "included", label: "What’s included" },
    (e.importantInfo.length > 0 || e.notSuitableFor.length > 0 || Boolean(e.meetingPoint)) && { id: "know", label: "Good to know" },
    (e.reviews.length > 0 || e.rating.count > 0) && { id: "reviews", label: "Reviews" },
    e.faqs.length > 0 && { id: "faq", label: "FAQ" },
  ];
  return links.filter((l): l is SectionLink => Boolean(l));
}

/** Breadcrumb + FAQ only. No review/rating markup while reviews are sample content. */
function structuredData(experience: Experience, crumbs: { label: string; href: string }[]) {
  const url = `${siteConfig.url}${experiencePath(experience.slug)}`;
  const graph: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [...crumbs.map((c) => ({ name: c.label, item: `${siteConfig.url}${c.href}` })), { name: experience.title, item: url }].map(
        (entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry }),
      ),
    },
  ];
  if (experience.faqs.length) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: experience.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
