import type { MetadataRoute } from "next";
import { NEW_PAGES_SITEMAP_PATH, SITEMAP_PATH, siteConfig } from "@/config/site";

/** /robots.txt: everything open to crawlers except internal endpoints. The admin is
 * deliberately not listed (that would advertise its address); its pages send noindex. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/cab-search/", "/wp-admin/"] }],
    sitemap: [`${siteConfig.url}${SITEMAP_PATH}`, `${siteConfig.url}${NEW_PAGES_SITEMAP_PATH}`],
  };
}
