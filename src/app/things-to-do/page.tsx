import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { THINGS_PATH } from "@/content/destinations/slugs";
import { ThingsArchiveView } from "@/features/destinations/things-archive-view";
import { sharePhoto } from "@/features/media/server/photo-text";
import { getThingsIndexSettings, getShareImage } from "@/features/settings/server/settings.service";

// Title and description are edited in the admin (Home page → The /things-to-do/ page).
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getThingsIndexSettings();
  const share = seo.image ? await sharePhoto(seo.image.src, seo.image.alt) : await getShareImage();
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: THINGS_PATH },
    openGraph: {
      type: "website",
      url: THINGS_PATH,
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      images: [share],
      locale: "en_US",
    },
  };
}

/** Every thing to do. Not found while none is published (src/proxy.ts). */
export default function ThingsToDoPage() {
  return <ThingsArchiveView />;
}
