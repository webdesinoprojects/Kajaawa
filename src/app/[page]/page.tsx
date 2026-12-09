import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { legacyMetadata, pageMetadata } from "@/features/pages/server/legacy-metadata";
import { getPage, listLivePagePaths } from "@/features/pages/server/pages.service";
import { LegacyPageView } from "@/features/pages/components/legacy-page-view";
import { PageView } from "@/features/pages/components/page-view";

/**
 * The whole page is built from its address (`params`), and each address is prerendered
 * on its own. A click to it waits for that page instead of showing a loading skeleton
 * first; this tells Next's dev "instant navigation" check that this is intended.
 */
export const instant = false;

/**
 * The whole page is static, and an address that has no fresh copy (a database page
 * published after the build, or one whose data a save just expired) waits for its page
 * to be generated, instead of being served from data captured at build time (see the
 * cab page route, app/cars/[slug]/page.tsx).
 */
export const ensureStatic = "navigation";

/** Top-level addresses only ("/shillong-tourism/"); /places/ and /blog/ have their own routes. */
const topLevel = (path: string) => path.match(/^\/([^/]+)\/$/)?.[1];

/**
 * The old site's top-level pages (/shillong-tourism/, /about-us/, …), each at its exact
 * URL. Pages of a moved category (the tour package lists, MOVE_PLAN.md) come from the
 * database, the rest from their JSON; every one is prerendered. Unknown paths 404 in
 * src/proxy.ts.
 */
export async function generateStaticParams() {
  let fromDb: string[] = [];
  try {
    fromDb = await listLivePagePaths();
  } catch (error) {
    // The JSON pages still build; the database pages then render on their first visit.
    console.error("[pages] Could not list the database pages to prerender:", error);
  }
  return [...fromDb, ...legacyPageUrls()]
    .map(topLevel)
    .filter((page): page is string => Boolean(page))
    .map((page) => ({ page }));
}

/**
 * The page at this address: from its JSON file while its category hasn't moved, else from
 * the database. (JSON first, so those pages never depend on the database.)
 */
async function findPage(slug: string) {
  const path = `/${slug}/`;
  const legacy = await getLegacyPage(path);
  if (legacy) return { kind: "legacy" as const, page: legacy };
  const page = await getPage(path);
  return page ? { kind: "db" as const, page } : null;
}

export async function generateMetadata({ params }: PageProps<"/[page]">): Promise<Metadata> {
  const found = await findPage((await params).page);
  if (!found) return {};
  return found.kind === "db" ? pageMetadata(found.page) : legacyMetadata(found.page);
}

export default async function OldSitePageRoute({ params }: PageProps<"/[page]">) {
  const found = await findPage((await params).page);
  if (!found) notFound();
  return found.kind === "db" ? <PageView page={found.page} /> : <LegacyPageView page={found.page} />;
}
