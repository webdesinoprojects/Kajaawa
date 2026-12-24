import type { MetadataRoute } from "next";
import { oldPagesSitemap } from "@/server/content/sitemap-pages";

/** /sitemap.xml: the old pages only. New pages are in /urlmiftah.xml (app/new-pages/sitemap.ts). */
export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return oldPagesSitemap();
}
