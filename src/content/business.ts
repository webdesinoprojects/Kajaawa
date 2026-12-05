/**
 * The business as listed on its Google Business Profile ("Kajaawa Tours and Cabs").
 * Name, address and phone must match that listing exactly (local SEO), so change
 * them only when the Google listing changes.
 */
import { siteConfig } from "@/config/site";

export const business = {
  name: "Kajaawa Tours and Cabs",
  street: "Lumdiengjri Road, Garikhana",
  city: "Shillong",
  region: "Meghalaya",
  postalCode: "793002",
  country: "IN",
  phone: "+91-6033114867",
} as const;

export const businessId = `${siteConfig.url}/#business`;

/** schema.org LocalBusiness node; reference it elsewhere with `{ "@id": businessId }`. */
export function businessLd(logo: string, email: string) {
  return {
    "@type": "TravelAgency",
    "@id": businessId,
    name: business.name,
    url: `${siteConfig.url}/`,
    logo,
    image: logo,
    email,
    telephone: business.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.street,
      addressLocality: business.city,
      addressRegion: business.region,
      postalCode: business.postalCode,
      addressCountry: business.country,
    },
    areaServed: ["Meghalaya", "Assam", "Arunachal Pradesh"],
  };
}
