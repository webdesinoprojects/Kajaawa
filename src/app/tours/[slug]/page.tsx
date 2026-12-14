import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { home } from "@/content/home";
import { destinationPathForRegion } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { resolveSitePath } from "@/content/routes";
import { getShareImage } from "@/features/settings/server/settings.service";
import type { Tour } from "@/content/tours/schema";
import { tourPath } from "@/content/tours/slugs";
import { listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { ExperienceCard } from "@/features/experiences/components/experience-card";
import { ExperiencePageView } from "@/features/experiences/components/experience-page-view";
import { getExperience, getExperienceCards, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { RelatedTours } from "@/features/tours/components/tour-details";
import { tourAsExperience } from "@/features/tours/tour-as-experience";
import { getTour, getTourCards, listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { Rail } from "@/ui/rail";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { pagePhotosLd } from "@/features/media/server/photo-ld";
import { sharePhoto } from "@/features/media/server/photo-text";
import { badgeOf } from "@/content/labels/schema";
import { getLabels } from "@/features/settings/server/settings.service";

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

/** Every published tour and experience is prerendered at build time; one published later renders on its first visit. */
export async function generateStaticParams() {
  const [tours, experiences] = await Promise.all([listLiveTourSlugs(), listLiveExperienceSlugs()]);
  return [...new Set([...tours, ...experiences])].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/tours/[slug]">): Promise<Metadata> {
  const slug = (await params).slug;
  const tour = await getTour(slug);
  if (!tour) {
    // An experience: same address style, same page design.
    const experience = await getExperience(slug);
    if (!experience) return {};
    const path = experiencePath(experience.slug);
    return {
      title: experience.seo.title,
      description: experience.seo.description,
      alternates: { canonical: path },
      // Sample content until real experiences are published.
      robots: { index: false, follow: true },
      openGraph: {
        type: "website",
        url: path,
        siteName: siteConfig.name,
        title: experience.seo.title,
        description: experience.seo.description,
        ...(experience.gallery[0] && { images: [await sharePhoto(experience.gallery[0].src, experience.gallery[0].alt)] }),
        locale: "en_US",
      },
      twitter: { card: "summary_large_image" },
    };
  }
  // Link previews: the tour's share photo, else its first photo, else the site's
  // default (this openGraph replaces the layout's, so it must always name one).
  const share = tour.seo.ogImage ? { src: tour.seo.ogImage, alt: null } : tour.gallery[0];
  // Title and description are the live page's own (Yoast), word for word.
  return {
    title: tour.seo.title,
    description: tour.seo.description,
    alternates: { canonical: tourPath(tour.slug) },
    openGraph: {
      type: "article",
      url: tourPath(tour.slug),
      siteName: siteConfig.name,
      title: tour.seo.title,
      description: tour.seo.description,
      images: [share ? await sharePhoto(share.src, share.alt) : await getShareImage()],
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * /tours/<slug>/ is a tour or an experience: both use the same page design (client decision,
 * 10 Dec 2026). The admin tags which is which; the visitor sees no difference in layout.
 */
export default async function TourPage({ params }: PageProps<"/tours/[slug]">) {
  const slug = (await params).slug;
  const tour = await getTour(slug);
  if (!tour) return <ExperienceVariant slug={slug} />;

  const related = tour.related ? await getTourCards(tour.related.slugs.filter((s) => s !== tour.slug)) : [];
  const [homeCrumb, toursCrumb] = home.nav;
  const crumbs = [homeCrumb, toursCrumb].filter(Boolean).map((n) => ({ label: n.label, href: n.href }));
  const experience = tourAsExperience(tour);
  const enquiryTitle = tour.enquiry.formTitle || "Send Enquiry";

  return (
    <PhotoTextScope data={[tour, related]}>
    <ExperiencePageView
      experience={experience}
      crumbs={crumbs}
      badge={badgeOf(tour.labels, await getLabels())}
      tagGroups={[]}
      tour={{ slug: tour.slug, title: tour.title, tiers: tour.price.tiers, adultsMax: tour.enquiry.adultsMax, childrenMax: tour.enquiry.childrenMax }}
      enquiry={{
        title: enquiryTitle,
        context: {
          tourSlug: tour.slug,
          ...(tour.enquiry.adultsMax && { adultsMax: tour.enquiry.adultsMax }),
          ...(tour.enquiry.childrenMax && { childrenMax: tour.enquiry.childrenMax }),
        },
      }}
      related={
        tour.related && related.length ? (
          <div className="bg-cloud py-14 md:py-18">
            <RelatedTours title={tour.related.title} cards={related} />
          </div>
        ) : null
      }
      jsonLd={await structuredData(tour, crumbs)}
    />
    </PhotoTextScope>
  );
}

async function ExperienceVariant({ slug }: { slug: string }) {
  const experience = await getExperience(slug);
  if (!experience) notFound();

  const related = await getExperienceCards(experience.related.filter((s) => s !== experience.slug));
  const crumbs = [
    { label: "Home", href: "/" },
    // The region's hub once it is published, else the tours archive.
    { label: experience.location.region, href: destinationPathForRegion(experience.location.region, await listLiveDestinationSlugs()) ?? "/tours/" },
  ];
  const tagGroups = experience.tagGroups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }));
  const url = `${siteConfig.url}${experiencePath(experience.slug)}`;
  const graph: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [...crumbs.map((c) => ({ name: c.label, item: `${siteConfig.url}${c.href}` })), { name: experience.title, item: url }].map((entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry })),
    },
  ];
  const photos = await pagePhotosLd({ url, name: experience.seo.title, photos: experience.gallery });
  if (photos) graph.push(photos);
  if (experience.faqs.length) {
    graph.push({ "@type": "FAQPage", url, mainEntity: experience.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) });
  }

  return (
    <PhotoTextScope data={[experience, related]}>
    <ExperiencePageView
      experience={experience}
      crumbs={crumbs}
      badge={badgeOf(experience.labels, await getLabels())}
      tagGroups={tagGroups}
      enquiry={{ title: "Request to book" }}
      related={
        related.length ? (
          <section aria-labelledby="related-title" className="flex flex-col gap-10 bg-cloud py-12 md:py-16">
            <Rail label="Related experiences" heading={{ id: "related-title", title: "You might also like" }}>
              {related.map((card) => (
                <div key={card.slug} className="w-[58vw] max-w-[16rem] shrink-0 snap-start sm:w-[16rem]">
                  <ExperienceCard card={card} sizes="(min-width: 640px) 256px, 58vw" />
                </div>
              ))}
            </Rail>
          </section>
        ) : null
      }
      jsonLd={{ "@context": "https://schema.org", "@graph": graph }}
    />
    </PhotoTextScope>
  );
}

/** Breadcrumb + FAQ data, as the live pages publish (Yoast), the trip, and the page's photos. */
async function structuredData(tour: Tour, crumbs: { label: string; href: string }[]) {
  const url = `${siteConfig.url}${tourPath(tour.slug)}`;
  const graph: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [...crumbs.map((c) => ({ name: c.label, item: `${siteConfig.url}${c.href}` })), { name: tour.title, item: url }].map(
        (entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry }),
      ),
    },
  ];
  graph.push(tripLd(tour, url));
  const photos = await pagePhotosLd({ url, name: tour.seo.title, photos: [tour.card.image, ...tour.gallery], about: `${url}#trip` });
  if (photos) graph.push(photos);
  if (tour.faq) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: tour.faq.items.map((q) => ({
        "@type": "Question",
        name: q.question,
        acceptedAnswer: { "@type": "Answer", text: q.answer.map((r) => r.text).join("") },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/**
 * The package itself: a TouristTrip, also typed Product so its price can show in
 * search results. The rating is the typed one shown at the top of the page (one rating
 * everywhere, client decision 14 Dec 2026); the reviews listed on the page go with it.
 */
function tripLd(tour: Tour, url: string) {
  const prices = tour.price.tiers.flatMap((t) => (t.amount != null ? [t.amount] : []));
  const rating = tour.card.rating;
  const reviews = tour.reviews?.items.filter((r) => r.rating > 0) ?? [];
  return {
    "@type": ["Product", "TouristTrip"],
    "@id": `${url}#trip`,
    name: tour.title,
    description: tour.seo.description,
    url,
    image: [...new Set([...tour.gallery.map((g) => g.src), ...(tour.card.image ? [tour.card.image] : [])])].slice(0, 6).map((src) => new URL(src, siteConfig.url).href),
    brand: { "@type": "Brand", name: siteConfig.name },
    ...(tour.duration && { additionalProperty: { "@type": "PropertyValue", name: tour.duration.label, value: tour.duration.value } }),
    ...(prices.length && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: Math.min(...prices),
        highPrice: Math.max(...prices),
        offerCount: prices.length,
        availability: "https://schema.org/InStock",
        url,
      },
    }),
    // Same rule as the page: no stars until the tour has a typed rating with a count.
    ...(rating && rating.count > 0 && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: rating.average,
        ratingCount: rating.count,
        bestRating: 5,
      },
    }),
    ...(reviews.length && {
      review: reviews.map((r) => ({
        "@type": "Review",
        author: { "@type": "Person", name: r.name },
        reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
        reviewBody: r.text,
      })),
    }),
  };
}
