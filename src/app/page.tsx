import { siteConfig } from "@/config/site";
import { businessLd } from "@/content/business";
import { home } from "@/content/home";
import { CabServicesSection } from "@/features/home/components/cab-services-section";
import { DestinationsSection } from "@/features/home/components/destinations-section";
import { FindBanner } from "@/features/home/components/find-banner";
import { HeroSection } from "@/features/home/components/hero-section";
import { IntroSection } from "@/features/home/components/intro-section";
import { DayToursSection, ToursSection } from "@/features/home/components/tours-section";
import { getContact, getHomeSettings, getSiteSettings } from "@/features/settings/server/settings.service";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";

/** Organization + WebSite data, matching what the live site publishes. */
async function structuredData() {
  const [{ seo }, site, contact] = await Promise.all([getHomeSettings(), getSiteSettings(), getContact()]);
  const logo = `${siteConfig.url}${home.brand.logo}`;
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
    ],
  };
}

export default async function HomePage() {
  return (
    <SiteShell taxiLinks>
      <HeroSection />
      <IntroSection />
      <ToursSection />
      <DayToursSection />
      <FindBanner />
      <DestinationsSection />
      <CabServicesSection />
      <JsonLd data={await structuredData()} />
    </SiteShell>
  );
}
