import { breadcrumbLd, destinationSectionTrail, experienceThemeCrumbLabel } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getDestination, listLiveExperienceThemePages } from "@/features/destinations/server/destinations.service";
import { destinationExperienceThemePath, destinationSectionPath } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { hubStats } from "@/features/destinations/components/hub-stats";
import { ThingsBrowser } from "@/features/destinations/components/things-browser";
import { FaqWithCallback, HubReviews } from "@/features/destinations/components/hub-sections";
import { experienceThemeTitle } from "@/features/destinations/experience-theme";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { JsonLd } from "@/ui/json-ld";
import { blankThemePage, hasExperienceThemePage, type Destination, type DestinationListing } from "@/content/destinations/schema";
import { subPageContent } from "@/features/destinations/sub-page";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { sharePhoto } from "@/features/media/server/photo-text";

/** Built from its address alone, prerendered per address (see the Things to do page). */
export const instant = false;

/** Static; an address with no fresh copy waits for its page (see the Things to do page). */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await listLiveExperienceThemePages()).map((pair) => {
    const [slug, theme] = pair.split("/") as [string, string];
    return { slug, theme };
  });
}

/** The destination and the experience theme, with the Things to do page's cards that have it (in that page's order), or null. */
async function load(params: PageProps<"/destinations/[slug]/experiences/[theme]">["params"]) {
  const { slug, theme: themeId } = await params;
  const destination = await getDestination(slug);
  const theme = destination?.experienceThemes.find((t) => t.id === themeId);
  if (!destination || !theme) return null;
  const things = destination.outings.filter((l) => l.experienceThemes.includes(theme.id));
  // Only a theme switched on in Theme pages has its own page (21 Dec 2026); `off`: it has things to do but no page.
  return things.length ? { destination, theme, things, off: !hasExperienceThemePage(destination, theme.id) } : null;
}

/**
 * The page's own content (Admin → Destinations → Theme pages → Experience theme pages, 19 Dec
 * 2026), each part falling back to the automatic one or the Things to do page's.
 */
function themeContent(destination: Destination, theme: { id: string; label: string }) {
  const own = destination.experienceThemePages?.[theme.id] ?? blankThemePage();
  const page = subPageContent(destination, "things");
  const title = own.title || experienceThemeTitle(theme.label, destination.name);
  return {
    phrase: theme.label.toLowerCase(),
    title,
    listTitle: own.listTitle || title,
    tagline: own.tagline || page.tagline,
    intro: own.intro.length ? own.intro : page.intro,
    // Its own, else the Things to do page's (its own, else the main page's photos and film).
    photo: own.photo ?? destination.thingsPage.photo,
    faqs: own.faqs.length ? own.faqs : page.faqs,
    seo: { title: own.seo.title, description: own.seo.description, image: own.seo.image ?? page.seo.image },
    page,
  };
}

/** The line above the intro: "9 adventure experiences in Meghalaya, run by our own local team." */
const themeLine = (name: string, phrase: string, count: number) => `${count} ${phrase} ${count === 1 ? "experience" : "experiences"} in ${name}, run by our own local team.`;

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]/experiences/[theme]">): Promise<Metadata> {
  const found = await load(params);
  if (!found || found.off) return {};
  const { destination, theme, things } = found;
  const path = destinationExperienceThemePath(destination.slug, theme.id);
  const content = themeContent(destination, theme);
  // Its own, else automatic: "Adventure Experiences in Meghalaya".
  const title = content.seo.title || `${theme.label} Experiences in ${destination.name}`;
  const description =
    content.seo.description || `${things.length} ${content.phrase} ${things.length === 1 ? "experience" : "experiences"} in ${destination.name}. Compare prices, durations and reviews, and book with a local expert.`;
  const image = content.seo.image;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Hidden from Google like the tour theme pages while the content is sample content.
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      url: path,
      siteName: siteConfig.name,
      title,
      description,
      ...(image && { images: [await sharePhoto(image.src, image.alt)] }),
      locale: "en_US",
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * One experience theme's things to do in a destination ("Adventure experiences in Meghalaya",
 * client request 19 Dec 2026): the Things to do page's hero and tabs, then every thing to do on
 * that page with the theme, with no filter (decided 19 Dec 2026). The Things to do page's "See
 * all" links lead here. Its photo, title, tagline, intro, list heading, FAQs and SEO can be its own.
 */
export default async function DestinationExperienceThemePage({ params }: PageProps<"/destinations/[slug]/experiences/[theme]">) {
  const found = await load(params);
  if (!found) notFound();
  // Switched off: to the Things to do page, where the theme's things to do are (21 Dec 2026).
  if (found.off) redirect(destinationSectionPath(found.destination.slug, "experiences"));
  const { destination, theme, things } = found;
  const { name, slug } = destination;
  const content = themeContent(destination, theme);
  const { page, phrase, title } = content;
  // Home > Destinations > Meghalaya > Adventure Experiences, like the tour theme pages.
  const crumbs = destinationSectionTrail(destination);
  // The Things to do page's reviews; the numbers under the photos count this theme's only.
  const reviews = await destinationReviews(destination, "things");
  const stats = hubStats({ ...destination, outings: things }, reviews, "things");

  return (
    <PhotoTextScope data={destination}>
      <SiteShell section="" enquiry={false}>
        <DestinationHero
          destination={destination}
          crumbs={crumbs}
          stats={stats}
          toursHref="#all"
          cta="Browse all experiences"
          current={experienceThemeCrumbLabel(theme.label)}
          title={title}
          tagline={content.tagline}
          intro={[themeLine(name, phrase, things.length), ...content.intro]}
          photo={content.photo}
          tabs={
            <StickyTabs floating={<DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} variant="float" />}>
              <DestinationTabs slug={slug} current="experiences" counts={tabCounts(destination)} variant="glass" />
            </StickyTabs>
          }
        />

        <section id="all" aria-labelledby="all-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-18">
          <div className="wrap flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-0">
            <h2 id="all-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {content.listTitle}
            </h2>
            <Link href={destinationSectionPath(slug, "experiences")} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
              Back to all {name} things to do
            </Link>
          </div>
          <ThingsBrowser name={name} experiences={things} themes={[]} phrase={phrase} />
        </section>

        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />

        <FaqWithCallback title={page.titles.faqs} faqs={content.faqs} callback={page.callback} />

        <EnquiryDialog title="Talk to a local expert">
          <EnquirySection title="Talk to a local expert" inDialog />
        </EnquiryDialog>

        <JsonLd data={structuredData(destination, theme, things, content.faqs)} />
      </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the theme's list. No rating markup while the content is sample content. */
function structuredData(destination: Destination, theme: { id: string; label: string }, things: DestinationListing[], faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationExperienceThemePath(destination.slug, theme.id)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: experienceThemeCrumbLabel(theme.label), url }),
      ...(faqs.length
        ? [{ "@type": "FAQPage", url, mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: things.map((l, i) => ({ "@type": "ListItem", position: i + 1, name: l.title, url: `${siteConfig.url}${l.href}` })),
      },
    ],
  };
}
