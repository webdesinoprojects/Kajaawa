import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { CabPageView } from "@/features/cabs/components/cab-page-view";
import { getCabIndexPage } from "@/features/cabs/server/cab-pages.service";
import { sharePhoto } from "@/features/media/server/photo-text";

/** Title and description are the page's own (from the database; the old site's, word for word, on import). */
export async function generateMetadata(): Promise<Metadata> {
  const page = await getCabIndexPage();
  if (!page) return {};
  const share = page.seo.ogImage ?? page.heroImage;
  return {
    title: page.seo.title,
    description: page.seo.description,
    alternates: { canonical: "/cars/" },
    openGraph: {
      type: "website",
      url: "/cars/",
      siteName: siteConfig.name,
      title: page.seo.title,
      description: page.seo.description,
      ...(share && { images: [await sharePhoto(share)] }),
      locale: "en_US",
    },
  };
}

export default async function CabsPage() {
  const page = await getCabIndexPage();
  if (!page) notFound();
  return <CabPageView page={page} slug={null} />;
}
