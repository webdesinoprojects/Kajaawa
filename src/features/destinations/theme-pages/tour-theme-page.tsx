import { breadcrumbLd, destinationSectionTrail, themeCrumbLabel } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { PreviewNote } from "@/features/live-preview/components/preview-note";
import { getDestination } from "@/features/destinations/server/destinations.service";
import { destinationSectionPath, destinationThemePath } from "@/content/destinations/slugs";
import { DestinationHero, type HubStats } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { hubStats } from "@/features/destinations/components/hub-stats";
import { ThemeBrowser } from "@/features/destinations/components/theme-browser";
import { phraseOf } from "@/features/destinations/tour-length";
import { FaqWithCallback, HubReviews } from "@/features/destinations/components/hub-sections";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { JsonLd } from "@/ui/json-ld";
import { blankThemePage, hasThemePage, type Destination, type DestinationListing } from "@/content/destinations/schema";
import { toursPageContent, toursPagePhoto } from "@/features/destinations/sub-page";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { gapsOf } from "@/features/sections/components/added-sections";
import { THEME_PAGE_SLOTS } from "@/features/destinations/destination-slots";
import { sharePhoto } from "@/features/media/server/photo-text";

/** The destination and the theme, with the Tours page's tours that have it (in that page's order), or null. */
async function load(slug: string, themeId: string, given?: Destination) {
  const destination = given ?? (await getDestination(slug));
  const theme = destination?.categories.find((c) => c.id === themeId);
  if (!destination || !theme) return null;
  const tours = destination.listings.filter((l) => l.categories.includes(theme.id));
  // Only a theme switched on in Theme pages has its own page (21 Dec 2026); `off`: it has tours but no page.
  return tours.length ? { destination, theme, tours, off: !hasThemePage(destination, theme.id) } : null;
}

/** "Meghalaya family tour packages". */
const themeTitle = (name: string, phrase: string) => `${name} ${phrase} tour packages`;

/**
 * The theme page's own content (Admin → Destinations → Theme pages, 19 Dec 2026), each part
 * falling back to what the page showed before: automatic, or the Tours page's.
 */
function themeContent(destination: Destination, theme: { id: string; label: string; wording?: string }) {
  const own = destination.themePages[theme.id] ?? blankThemePage();
  const page = toursPageContent(destination);
  const phrase = phraseOf(theme);
  const title = own.title || themeTitle(destination.name, phrase);
  return {
    phrase,
    title,
    listTitle: own.listTitle || title,
    tagline: own.tagline || page.tagline,
    intro: own.intro.length ? own.intro : page.intro,
    photo: own.photo ?? toursPagePhoto(destination),
    faqs: own.faqs.length ? own.faqs : page.faqs,
    seo: { title: own.seo.title, description: own.seo.description, image: own.seo.image ?? page.seo.image },
    page,
  };
}

/**
 * The line above the Tours page's intro, from the numbers (decided 15 Dec 2026):
 * "57 family tours in Meghalaya, from day trips to 13-day journeys, run by our own local team."
 */
function themeLine(name: string, phrase: string, { tours, minDays, maxDays }: HubStats): string {
  if (tours === 1) return `1 ${phrase} tour in ${name}, run by our own local team.`;
  const length =
    !maxDays ? "" // No tour's length can be read.
    : maxDays <= 1 ? ", all day trips"
    : minDays === maxDays ? `, all ${maxDays}-day trips`
    : minDays <= 1 ? `, from day trips to ${maxDays}-day journeys`
    : `, from ${minDays} to ${maxDays} days`;
  return `${tours} ${phrase} tours in ${name}${length}, run by our own local team.`;
}

/** Google title case: "river and lake" → "River and Lake" (short joining words stay small). */
const SMALL = new Set(["a", "an", "and", "&", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
const titleCase = (text: string) =>
  text.replace(/\S+/g, (w, i: number) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)));

export async function tourThemeMetadata(slug: string, themeId: string): Promise<Metadata> {
  const found = await load(slug, themeId);
  if (!found || found.off) return {};
  const { destination, theme, tours } = found;
  const path = destinationThemePath(destination.slug, theme.id);
  const content = themeContent(destination, theme);
  const { phrase } = content;
  // Its own (19 Dec 2026), else automatic (decided 15 Dec 2026).
  const title = content.seo.title || `${destination.name} ${titleCase(phrase)} Tour Packages`;
  const description = content.seo.description || `${tours.length} ${themeTitle(destination.name, phrase)}. Compare prices, durations and itineraries, and book with a local expert.`;
  // Its own share photo, else the Tours page's (its own, else the main page's), 15 Dec 2026.
  const image = content.seo.image;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Hidden from Google like the Tours page while its tours are sample content.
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
 * One theme's tours in a destination ("Meghalaya family tour packages"): the Tours page's
 * hero and tabs, then every tour on the Tours page that has the theme, all at once
 * (15 Dec 2026). The Tours page's "See all" links lead here. Its photo, title, tagline,
 * intro, list heading, FAQs and SEO can be its own (themeContent, 19 Dec 2026).
 */
/** `preview`: the destination as typed in the editor, for its live preview (24 Dec 2026). */
export async function TourThemePage({ slug: destinationSlug, themeId, preview }: { slug: string; themeId: string; preview?: Destination }) {
  const found = await load(destinationSlug, themeId, preview);
  if (preview && !found) return <PreviewNote>No page to show: no published tours on the Tours page have this theme.</PreviewNote>;
  if (preview && found?.off) return <PreviewNote>This theme has no page of its own. Turn on “Give this theme its own page” to see it.</PreviewNote>;
  if (!found) notFound();
  // Switched off: to the Tours page, where the theme's tours are (21 Dec 2026).
  if (found.off) redirect(destinationSectionPath(found.destination.slug, "tours"));
  const { destination, theme, tours } = found;
  const { name, slug } = destination;
  const content = themeContent(destination, theme);
  const { page, phrase, title } = content;
  const toursHref = destinationSectionPath(slug, "tours");
  // Home > Destinations > Delhi > Honeymoon Tours (client's list, 15 Dec 2026).
  const crumbs = destinationSectionTrail(destination);
  // The numbers under the photos count this theme's tours only.
  // The same reviews as its Tours page, so the same rating (18 Dec 2026).
  const reviews = await destinationReviews(destination, "tours");
  const stats = hubStats({ ...destination, listings: tours, outings: [] }, reviews);

  // The sections staff added on this theme's page (30 Dec 2026).
  const gap = gapsOf(destination.themePages?.[theme.id]?.added, THEME_PAGE_SLOTS, { className: "py-10 md:py-12" });

  return (
    <PhotoTextScope data={destination}>
      <SiteShell section="" enquiry={false}>
        <DestinationHero
          destination={destination}
          crumbs={crumbs}
          stats={stats}
          toursHref="#tours"
          current={themeCrumbLabel(theme.label)}
          title={title}
          tagline={content.tagline}
          intro={[themeLine(name, phrase, stats), ...content.intro]}
          photo={content.photo}
          tabs={
            <StickyTabs floating={<DestinationTabs slug={slug} current="tours" counts={tabCounts(destination)} open={destination.openSections} variant="float" />}>
              <DestinationTabs slug={slug} current="tours" counts={tabCounts(destination)} open={destination.openSections} variant="glass" />
            </StickyTabs>
          }
        />
        {gap("top")}

        <section id="tours" aria-labelledby="tours-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-18">
          <div className="wrap flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-0">
            <h2 id="tours-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {content.listTitle}
            </h2>
            <Link href={toursHref} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
              Back to all {name} tours
            </Link>
          </div>
          <ThemeBrowser theme={phrase} tours={tours} />
        </section>

        {/* The Tours page's reviews, FAQs and callback box (each falls back to the main page's), as agreed 15 Dec 2026. */}
        {gap("list")}
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />
        {gap("reviews")}

        <FaqWithCallback title={page.titles.faqs} faqs={content.faqs} callback={page.callback} />
        {gap("faqs")}

        {/* "Talk to a local expert", "Get a callback" and "Send Enquiry" open the enquiry form as a popup. */}
        <EnquiryDialog title="Talk to a local expert">
          <EnquirySection title="Talk to a local expert" inDialog />
        </EnquiryDialog>

        <JsonLd data={structuredData(destination, theme, tours, content.faqs)} />
      </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the theme's tour list. No rating markup while tours and reviews are sample content. */
function structuredData(destination: Destination, theme: { id: string; label: string }, tours: DestinationListing[], faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationThemePath(destination.slug, theme.id)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: themeCrumbLabel(theme.label), url }),
      ...(faqs.length
        ? [
            {
              "@type": "FAQPage",
              url,
              mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
            },
          ]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: tours.map((l, i) => ({ "@type": "ListItem", position: i + 1, name: l.title, url: `${siteConfig.url}${l.href}` })),
      },
    ],
  };
}
