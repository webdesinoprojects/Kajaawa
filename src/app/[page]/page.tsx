import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { legacyMetadata } from "@/features/pages/server/legacy-metadata";
import { LegacyPageView } from "@/features/pages/components/legacy-page-view";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The old site's top-level pages (/shillong-tourism/, /about-us/, …), each at its
 * exact URL. Every one is prerendered; unknown paths 404 in src/proxy.ts.
 */
export async function generateStaticParams() {
  return legacyPageUrls()
    .map((url) => url.match(/^\/([^/]+)\/$/)?.[1])
    .filter((page): page is string => Boolean(page))
    .map((page) => ({ page }));
}

export async function generateMetadata({ params }: PageProps<"/[page]">): Promise<Metadata> {
  const page = await getLegacyPage(`/${(await params).page}/`);
  return page ? legacyMetadata(page) : {};
}

export default async function LegacyPageRoute({ params }: PageProps<"/[page]">) {
  const page = await getLegacyPage(`/${(await params).page}/`);
  if (!page) notFound();
  return <LegacyPageView page={page} />;
}
