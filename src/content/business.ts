/**
 * The business as listed on its Google Business Profile ("Kajaawa Tours and Cabs").
 * Name, address and phone must match that listing exactly (local SEO), so change
 * them only when the Google listing changes.
 */
import { siteConfig } from "@/config/site";
import type { SiteSettings } from "@/content/settings/schema";

export const businessId = `${siteConfig.url}/#business`;


/** The Google listing's data, from the contact details in the site settings. */
export function businessLd(logo: string, contact: SiteSettings["contact"]) {
  return {
    "@type": "TravelAgency",
    "@id": businessId,
    name: contact.name,
    url: `${siteConfig.url}/`,
    logo,
    image: logo,
    email: contact.email,
    telephone: contact.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: contact.street,
      addressLocality: contact.city,
      addressRegion: contact.region,
      postalCode: contact.postalCode,
      addressCountry: contact.country,
    },
    areaServed: ["Meghalaya", "Assam", "Arunachal Pradesh"],
  };
}
