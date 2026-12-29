import { NoticeBar } from "@/features/home/components/notice-bar";
import { liveLinkTest } from "@/features/links/server/live-links";
import { resolveSitePath } from "@/content/routes";
import { ReviewsSection } from "@/features/home/components/reviews-section";
import { siteConfig } from "@/config/site";
import type { HomeSettings } from "@/content/settings/schema";
import { businessLd } from "@/content/business";
import { home } from "@/content/home";
import { CabServicesSection } from "@/features/home/components/cab-services-section";
import { DestinationsSection } from "@/features/home/components/destinations-section";
import { FindBanner } from "@/features/home/components/find-banner";
import { HeroSection } from "@/features/home/components/hero-section";
import { IntroSection } from "@/features/home/components/intro-section";
import { DayToursSection, ToursSection } from "@/features/home/components/tours-section";
import { WhyChooseSection } from "@/features/home/components/why-choose-section";
import { getContact, getHomeSettings, getSiteSettings } from "@/features/settings/server/settings.service";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";
import { pagePhotosLd } from "@/features/media/server/photo-ld";

/** Organization + WebSite data, matching what the live site publishes, and the home page with its photos. */
async function structuredData() {
  const [{ seo, heroPhotos }, site, contact] = await Promise.all([getHomeSettings(), getSiteSettings(), getContact()]);
  const logo = `${siteConfig.url}${home.brand.logo}`;
  const photos = await pagePhotosLd({ url: `${siteConfig.url}/`, name: seo.title, photos: heroPhotos });
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteConfig.url}/#organization`,
        name: siteConfig.name,
        url: `${siteConfig.url}/`,
        logo,
        email: contact.email.value,
        telephone: contact.call.value,
        sameAs: site.social.map((l) => l.href),
      },
      businessLd(logo, contact.details),
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}/#website`,
        url: `${siteConfig.url}/`,
        name: siteConfig.name,
        description: seo.description,
        publisher: { "@id": `${siteConfig.url}/#organization` },
      },
      // The home page itself, with its top photos (image SEO).
      ...(photos ? [{ ...photos, isPartOf: { "@id": `${siteConfig.url}/#website` } }] : []),
    ],
  };
}

/** The bar above the menu. A link to a page that isn't live is left out; its text still shows. */
async function noticeBar({ items, colour }: HomeSettings["notices"]) {
  const isLive = await liveLinkTest();
  return <NoticeBar colour={colour} notices={items.map(({ link, ...n }) => (link && isLive(link.href) ? { ...n, link: { label: link.label, href: resolveSitePath(link.href) } } : n))} />;
}

/** The home page: "/" and the admin's live preview of it. */
export async function HomePage() {
  const { taxiLinks, notices } = await getHomeSettings();
  return (
    <SiteShell taxiLinks={taxiLinks ?? true} notice={notices.show && notices.items.length ? await noticeBar(notices) : undefined}>
      <HeroSection />
      <IntroSection />
      <ToursSection />
      <DayToursSection />
      <FindBanner />
      <DestinationsSection />
      <ReviewsSection />
      <WhyChooseSection />
      <CabServicesSection />
      <JsonLd data={await structuredData()} />
    </SiteShell>
  );
}
