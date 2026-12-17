import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import type { LegacyPage } from "@/content/pages";
import type { Page } from "@/content/pages/schema";
import { sharePhoto } from "@/features/media/server/photo-text";

/** Same title, description, canonical and robots as the old page. */
export function legacyMetadata(page: LegacyPage): Promise<Metadata> {
  return metadata({ ...page.seo, canonical: page.seo.canonical }, page.hero ?? null);
}

/** A page from the database: its canonical address is always its own. */
export function pageMetadata(page: Page): Promise<Metadata> {
  return metadata({ ...page.seo, canonical: page.path }, page.seo.image ?? page.hero ?? null);
}

/** `hero`: the page's top photo, also its share photo (with its description). */
async function metadata(seo: { title: string; description: string; canonical: string; robots?: string }, hero: { src: string; alt?: string | null } | null): Promise<Metadata> {
  const noindex = /noindex/i.test(seo.robots ?? "");
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: seo.canonical },
    ...(noindex && { robots: { index: false, follow: !/nofollow/i.test(seo.robots ?? "") } }),
    openGraph: {
      type: "article",
      url: seo.canonical,
      siteName: siteConfig.name,
      title: seo.title,
      description: seo.description,
      ...(hero?.src && { images: [await sharePhoto(hero.src, hero.alt)] }),
      locale: "en_US",
    },
  };
}
