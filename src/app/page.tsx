import { siteConfig } from "@/config/site";
import { businessLd } from "@/content/business";
import { home } from "@/content/home";
import { CabServicesSection } from "@/features/home/components/cab-services-section";
import { DestinationsSection } from "@/features/home/components/destinations-section";
import { FindBanner } from "@/features/home/components/find-banner";
import { HeroSection } from "@/features/home/components/hero-section";
import { IntroSection } from "@/features/home/components/intro-section";
import { DayToursSection, ToursSection } from "@/features/home/components/tours-section";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { JsonLd } from "@/ui/json-ld";

/** Organization + WebSite data, matching what the live site publishes. */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteConfig.url}/#organization`,
      name: siteConfig.name,
      url: `${siteConfig.url}/`,
      logo: `${siteConfig.url}${home.brand.logo}`,
      email: home.contact.email.value,
      telephone: home.contact.call.value,
      sameAs: home.footer.followUs.links.map((l) => l.href),
    },
    businessLd(`${siteConfig.url}${home.brand.logo}`, home.contact.email.value),
    {
      "@type": "WebSite",
      "@id": `${siteConfig.url}/#website`,
      url: `${siteConfig.url}/`,
      name: siteConfig.name,
      description: home.seo.description,
      publisher: { "@id": `${siteConfig.url}/#organization` },
    },
  ],
};

export default function HomePage() {
  return (
    <SiteShell taxiLinks>
      <HeroSection />
      <IntroSection />
      <ToursSection />
      <DayToursSection />
      <FindBanner />
      <DestinationsSection />
      <CabServicesSection />
      <JsonLd data={structuredData} />
    </SiteShell>
  );
}
