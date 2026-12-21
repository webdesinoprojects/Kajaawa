import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { cabPath } from "@/content/cabs/slugs";
import { CabPageView } from "@/features/cabs/components/cab-page-view";
import { getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { sharePhoto } from "@/features/media/server/photo-text";
import { hasAddressCode } from "@/content/address-codes";
import { listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { TaxiPackagePage, packageMetadata } from "@/features/cab-booking/package-page";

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
 * Every published cab page is prerendered at build time, and the taxi packages added in the
 * client's address style (code "-tp101", 21 Dec 2026), which live here too; one published later
 * renders on its first visit.
 */
export async function generateStaticParams() {
  const [cabs, packages] = await Promise.all([listLiveCabSlugs(), listLivePackageSlugs()]);
  return [...cabs, ...packages.filter(isCodedPackage)].map((slug) => ({ slug }));
}

/** A taxi package's address ("5-days-delhi-tp101"); a cab page's address never ends in a package code. */
const isCodedPackage = (slug: string) => hasAddressCode(slug, "taxiPackage");

export async function generateMetadata({ params }: PageProps<"/cars/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (isCodedPackage(slug)) return packageMetadata(slug);
  const page = await getCabPage(slug);
  if (!page) return {};
  const canonical = cabPath(page.slug);
  const share = page.seo.ogImage ?? page.heroImage;
  return {
    title: page.seo.title,
    description: page.seo.description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: siteConfig.name,
      title: page.seo.title,
      description: page.seo.description,
      ...(share && { images: [await sharePhoto(share)] }),
      locale: "en_US",
    },
  };
}

export default async function CabPageRoute({ params }: PageProps<"/cars/[slug]">) {
  const { slug } = await params;
  if (isCodedPackage(slug)) return <TaxiPackagePage slug={slug} />;
  const page = await getCabPage(slug);
  if (!page) notFound();
  return <CabPageView page={page} slug={page.slug} destinations={page.destinations} locations={page.locations} />;
}
