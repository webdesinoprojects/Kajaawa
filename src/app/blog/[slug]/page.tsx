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

/** /blog/<slug>/: the old site's blog posts. Unknown slugs 404 in src/proxy.ts. */
export async function generateStaticParams() {
  return legacyPageUrls()
    .map((url) => url.match(/^\/blog\/([^/]+)\/$/)?.[1])
    .filter((slug): slug is string => Boolean(slug))
    .map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const page = await getLegacyPage(`/blog/${(await params).slug}/`);
  return page ? legacyMetadata(page) : {};
}

export default async function BlogPostRoute({ params }: PageProps<"/blog/[slug]">) {
  const page = await getLegacyPage(`/blog/${(await params).slug}/`);
  if (!page) notFound();
  return <LegacyPageView page={page} />;
}
