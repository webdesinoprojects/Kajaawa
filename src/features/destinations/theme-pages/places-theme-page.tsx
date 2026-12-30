import { breadcrumbLd, destinationSectionTrail, placesThemeCrumbLabel } from "@/features/breadcrumbs/breadcrumbs";
import type { Metadata } from "next";
import { destinationReviews } from "@/features/destinations/server/hub-reviews";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { PreviewNote } from "@/features/live-preview/components/preview-note";
import { getDestination } from "@/features/destinations/server/destinations.service";
import { attractionPath, destinationPlacesThemePath, destinationSectionPath, placesThemeSegment } from "@/content/destinations/slugs";
import { DestinationHero } from "@/features/destinations/components/destination-hero";
import { DestinationTabs, tabCounts } from "@/features/destinations/components/destination-tabs";
import { StickyTabs } from "@/features/destinations/components/sticky-tabs";
import { hubStats } from "@/features/destinations/components/hub-stats";
import { PlacesBrowser } from "@/features/destinations/components/places-browser";
import { FaqWithCallback, HubReviews } from "@/features/destinations/components/hub-sections";
import { EnquiryDialog } from "@/features/enquiry/components/enquiry-dialog";
import { EnquirySection } from "@/features/enquiry/components/enquiry-section";
import { JsonLd } from "@/ui/json-ld";
import { blankThemePage, hasAttractionThemePage, type Destination } from "@/content/destinations/schema";
import { subPageContent } from "@/features/destinations/sub-page";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { gapsOf } from "@/features/sections/components/added-sections";
import { THEME_PAGE_SLOTS } from "@/features/destinations/destination-slots";
import { sharePhoto } from "@/features/media/server/photo-text";
import { placesThemeTitle } from "@/features/destinations/places-theme";


/**
 * The destination and the attraction theme at this address part ("waterfalls-places"), with the
 * destination's places that have it (in the Attractions page's order), or null.
 */
async function load(slug: string, segment: string, given?: Destination) {
  const destination = given ?? (await getDestination(slug));
  const theme = destination?.attractionThemes.find((t) => placesThemeSegment(t.id) === segment);
  if (!destination || !theme) return null;
  const places = destination.attractions.filter((a) => a.themes.includes(theme.id));
  // Only a theme switched on in Theme pages has its own page; every one starts off (21 Dec 2026).
  return places.length ? { destination, theme, places, off: !hasAttractionThemePage(destination, theme.id) } : null;
}

/**
 * The page's own content (Admin → Destinations → Theme pages → Places theme pages, 21 Dec 2026),
 * each part falling back to the automatic one or the Attractions page's.
 */
function themeContent(destination: Destination, theme: { id: string; label: string }) {
  const own = destination.attractionThemePages?.[theme.id] ?? blankThemePage();
  const page = subPageContent(destination, "attractions");
  const title = own.title || placesThemeTitle(theme.label, destination.name);
  return {
    phrase: theme.label.toLowerCase(),
    title,
    listTitle: own.listTitle || title,
    tagline: own.tagline || page.tagline,
    intro: own.intro.length ? own.intro : page.intro,
    // Its own, else the Attractions page's (its own, else the main page's photos and film).
    photo: own.photo ?? destination.attractionsPage.photo,
    faqs: own.faqs.length ? own.faqs : page.faqs,
    seo: { title: own.seo.title, description: own.seo.description, image: own.seo.image ?? page.seo.image },
    page,
  };
}

/** The line above the intro: "6 places to visit in Meghalaya for waterfalls." */
const themeLine = (name: string, phrase: string, count: number) => `${count} ${count === 1 ? "place" : "places"} to visit in ${name} for ${phrase}.`;

export async function placesThemeMetadata(slug: string, segment: string): Promise<Metadata> {
  const found = await load(slug, segment);
  if (!found || found.off) return {};
  const { destination, theme, places } = found;
  const path = destinationPlacesThemePath(destination.slug, theme.id);
  const content = themeContent(destination, theme);
  const title = content.seo.title || content.title;
  const description =
    content.seo.description || `${places.length} ${places.length === 1 ? "place" : "places"} to visit in ${destination.name} for ${content.phrase}. Timings, entry fees, tips and the tours that go there.`;
  const image = content.seo.image;
  return {
    title,
    description,
    alternates: { canonical: path },
    // Hidden from Google like the other theme pages while the content is sample content.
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
 * One attraction theme's places in a destination ("Waterfalls in Meghalaya", client's address
 * list, 21 Dec 2026): the Attractions page's hero and tabs, then every place there with the theme,
 * with no filter. The Attractions page's "See all" links lead here. Its photo, title, tagline,
 * intro, list heading, FAQs and SEO can be its own.
 */
/** `preview`: the destination as typed in the editor, for its live preview (24 Dec 2026). */
export async function PlacesThemePage({ slug: destinationSlug, segment, preview }: { slug: string; segment: string; preview?: Destination }) {
  const found = await load(destinationSlug, segment, preview);
  if (preview && !found) return <PreviewNote>No page to show: no published attractions have this theme.</PreviewNote>;
  if (preview && found?.off) return <PreviewNote>This theme has no page of its own. Turn on “Give this theme its own page” to see it.</PreviewNote>;
  if (!found) notFound();
  // Switched off: to the Attractions page, where the theme's places are.
  if (found.off) redirect(destinationSectionPath(found.destination.slug, "attractions"));
  const { destination, theme, places } = found;
  const { name, slug } = destination;
  const content = themeContent(destination, theme);
  const { page, phrase, title } = content;
  // Home > Destinations > Meghalaya > Waterfalls, like the other theme pages.
  const crumbs = destinationSectionTrail(destination);
  // The Attractions page's reviews and numbers; the first number counts this theme's places.
  const reviews = await destinationReviews(destination, "all");
  const stats = hubStats(destination, reviews);

  // The sections staff added on this theme's page (30 Dec 2026).
  const gap = gapsOf(destination.attractionThemePages?.[theme.id]?.added, THEME_PAGE_SLOTS, { className: "py-10 md:py-12" });

  return (
    <PhotoTextScope data={destination}>
      <SiteShell section="" enquiry={false}>
        <DestinationHero
          destination={destination}
          crumbs={crumbs}
          stats={stats}
          first={{ value: String(places.length), label: places.length === 1 ? "place to visit" : "places to visit" }}
          toursHref="#places"
          cta="Browse all places"
          current={placesThemeCrumbLabel(theme.label)}
          title={title}
          tagline={content.tagline}
          intro={[themeLine(name, phrase, places.length), ...content.intro]}
          photo={content.photo}
          tabs={
            <StickyTabs floating={<DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} open={destination.openSections} variant="float" />}>
              <DestinationTabs slug={slug} current="attractions" counts={tabCounts(destination)} open={destination.openSections} variant="glass" />
            </StickyTabs>
          }
        />
        {gap("top")}

        <section id="places" aria-labelledby="places-title" className="scroll-mt-28 bg-cloud pt-12 pb-14 md:scroll-mt-36 md:pt-16 md:pb-18">
          <div className="wrap flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-6">
            <h2 id="places-title" className="font-display text-title font-bold tracking-[-0.03em]">
              {content.listTitle}
            </h2>
            <Link href={destinationSectionPath(slug, "attractions")} className="inline-flex shrink-0 items-center font-display font-semibold whitespace-nowrap underline decoration-mandarin decoration-2 underline-offset-[6px]">
              Back to all {name} places
            </Link>
          </div>
          <PlacesBrowser name={name} attractions={places} themes={[]} destinationSlug={slug} />
        </section>

        {gap("list")}
        <HubReviews name={name} rating={stats.rating} reviewCount={stats.reviews} reviews={reviews} title={page.titles.reviews} />
        {gap("reviews")}

        <FaqWithCallback title={page.titles.faqs} faqs={content.faqs} callback={page.callback} />
        {gap("faqs")}

        <EnquiryDialog title="Talk to a local expert">
          <EnquirySection title="Talk to a local expert" inDialog />
        </EnquiryDialog>

        <JsonLd data={structuredData(destination, theme, places, content.faqs)} />
      </SiteShell>
    </PhotoTextScope>
  );
}

/** Breadcrumb, FAQ and the theme's list of places. */
function structuredData(destination: Destination, theme: { id: string; label: string }, places: Destination["attractions"], faqs: Destination["faqs"]) {
  const url = `${siteConfig.url}${destinationPlacesThemePath(destination.slug, theme.id)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd(destinationSectionTrail(destination), { label: placesThemeCrumbLabel(theme.label), url }),
      ...(faqs.length
        ? [{ "@type": "FAQPage", url, mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]
        : []),
      {
        "@type": "ItemList",
        url,
        itemListElement: places.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: `${siteConfig.url}${attractionPath(destination.slug, p.slug)}` })),
      },
    ],
  };
}
