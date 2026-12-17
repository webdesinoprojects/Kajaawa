import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { archivePageNumbers } from "@/content/tour-archive";
import { sharePhoto } from "@/features/media/server/photo-text";
import { getShareImage, getToursIndexSettings } from "@/features/settings/server/settings.service";
import { TourArchiveView } from "@/features/tours/components/tour-archive-view";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The whole page is static, and an address that has no fresh copy (one published after
 * the build, or one whose data an admin save just expired) waits for its page to be
 * generated. Without this, Next serves the route's generic shell filled from data
 * captured at build time while it regenerates in the background, so the first visitor
 * after a save sees the old content (see plan.md, 7 Dec 2026, stale content).
 */
export const ensureStatic = "navigation";

/**
 * The live site answers /tours/page/2/ … /tours/page/<last>/ with the same
 * listing as /tours/ and a self-referencing canonical; these URLs keep working
 * the same way. Higher numbers 404 (see src/proxy.ts), as on the live site.
 */
export async function generateStaticParams() {
  return archivePageNumbers.map((n) => ({ n: String(n) }));
}

export async function generateMetadata({ params }: PageProps<"/tours/page/[n]">): Promise<Metadata> {
  const { n } = await params;
  const canonical = `/tours/page/${n}/`;
  const { seo } = await getToursIndexSettings();
  const share = seo.image ? await sharePhoto(seo.image.src, seo.image.alt) : await getShareImage();
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      images: [share],
      locale: "en_US",
    },
  };
}

export default async function ToursPagedPage({ params }: PageProps<"/tours/page/[n]">) {
  const { n } = await params;
  if (!archivePageNumbers.includes(Number(n))) notFound();
  return <TourArchiveView />;
}
