import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { getShareImage, getSiteSettings } from "@/features/settings/server/settings.service";
import { DESTINATIONS_HEADING, DESTINATIONS_INTRO, DestinationIndex } from "@/features/destinations/components/destination-index";
import { listDestinationCards, type DestinationCard } from "@/features/destinations/server/destinations.service";

const TITLE = `${DESTINATIONS_HEADING} | ${siteConfig.name}`;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: TITLE,
    description: DESTINATIONS_INTRO,
    alternates: { canonical: "/destinations/" },
    openGraph: {
      type: "website",
      url: "/destinations/",
      siteName: siteConfig.name,
      title: TITLE,
      description: DESTINATIONS_INTRO,
      images: [await getShareImage()],
      locale: "en_US",
    },
  };
}

/**
 * /destinations/: the header's "Destinations" link. Every published destination as a
 * card, A–Z; each opens its hub. Cached with the destinations (tag `destinations`), so
 * publishing or unpublishing one in the admin changes this list on the next visit.
 */
export default async function DestinationsPage() {
  let cards: DestinationCard[] = [];
  try {
    cards = await listDestinationCards();
  } catch (error) {
    // The page still answers (with a link to the tours) if the database can't be read.
    console.error("[destinations] Could not read destinations for /destinations/:", error);
  }
  const { destinationsTaxiLinks, listPages } = await getSiteSettings();
  return <DestinationIndex cards={cards} taxiLinks={destinationsTaxiLinks ?? true} added={listPages.destinations} />;
}
