import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { ATTRACTIONS_PATH } from "@/content/destinations/slugs";
import { AttractionArchiveView } from "@/features/attractions/attraction-archive-view";
import { sharePhoto } from "@/features/media/server/photo-text";
import { getAttractionsIndexSettings, getShareImage } from "@/features/settings/server/settings.service";

// Title and description are edited in the admin (Home page → The /attractions/ page).
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getAttractionsIndexSettings();
  const share = seo.image ? await sharePhoto(seo.image.src, seo.image.alt) : await getShareImage();
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: ATTRACTIONS_PATH },
    openGraph: {
      type: "website",
      url: ATTRACTIONS_PATH,
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      images: [share],
      locale: "en_US",
    },
  };
}

/** Every attraction. Not found while none is published (src/proxy.ts). */
export default function AttractionsPage() {
  return <AttractionArchiveView />;
}
