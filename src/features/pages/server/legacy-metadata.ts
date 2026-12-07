import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import type { LegacyPage } from "@/content/pages";
import type { Page } from "@/content/pages/schema";

/** Same title, description, canonical and robots as the old page. */
export function legacyMetadata(page: LegacyPage): Metadata {
  return metadata({ ...page.seo, canonical: page.seo.canonical }, page.hero?.src ?? null);
}

/** A page from the database: its canonical address is always its own. */
export function pageMetadata(page: Page): Metadata {
  return metadata({ ...page.seo, canonical: page.path }, page.hero?.src ?? null);
}

function metadata(seo: { title: string; description: string; canonical: string; robots?: string }, image: string | null): Metadata {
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
      ...(image && { images: [{ url: image }] }),
      locale: "en_US",
    },
  };
}
