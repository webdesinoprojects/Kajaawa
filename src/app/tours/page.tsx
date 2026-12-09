import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { tourArchive } from "@/content/tour-archive";
import { getShareImage, getToursIndexSettings } from "@/features/settings/server/settings.service";
import { TourArchiveView } from "@/features/tours/components/tour-archive-view";

// Title and description are edited in the admin (the live page's own, from Yoast, to begin with).
export async function generateMetadata(): Promise<Metadata> {
  const [{ seo }, share] = await Promise.all([getToursIndexSettings(), getShareImage()]);
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: tourArchive.seo.canonical },
    openGraph: {
      type: "website",
      url: tourArchive.seo.canonical,
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      images: [share],
      locale: "en_US",
    },
  };
}

export default function ToursPage() {
  return <TourArchiveView />;
}
