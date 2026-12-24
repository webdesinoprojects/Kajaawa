import type { MetadataRoute } from "next";
import { newPagesSitemap } from "@/server/content/sitemap-pages";

/**
 * /urlmiftah.xml: new pages only (NEW_PAGES_SITEMAP_PATH). Next.js builds this file at
 * /new-pages/sitemap.xml; next.config.ts serves it at the public address.
 */
export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return newPagesSitemap();
}
