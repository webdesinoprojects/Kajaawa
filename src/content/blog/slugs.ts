/** Blog addresses. No server-only imports: the proxy and the served-paths list use it. */
export const blogPath = (slug: string) => `/blog/${slug}/`;
export const isBlogPostPath = (path: string) => /^\/blog\/[a-z0-9-]+\/$/.test(path);

/**
 * The blog's list pages (16 Dec 2026). "categories" and "destinations" are taken, so no
 * post can use them as its address.
 */
export const RESERVED_BLOG_SLUGS: ReadonlySet<string> = new Set(["categories", "destinations"]);
/** The old site's blog archive address. Shows the blog page (a rewrite in next.config.ts); in /urlmiftah.xml. */
export const BLOG_ARCHIVE_PATH = "/category/blog/";
export const BLOG_CATEGORIES_PATH = "/blog/categories/";
export const BLOG_DESTINATIONS_PATH = "/blog/destinations/";
/** /blog/categories/travel-guides/ */
export const blogCategoryPath = (category: string) => `${BLOG_CATEGORIES_PATH}${category}/`;
/** /blog/destinations/delhi/ */
export const blogDestinationPath = (destination: string) => `${BLOG_DESTINATIONS_PATH}${destination}/`;
/** /blog/destinations/delhi/travel-guides/ */
export const blogDestinationCategoryPath = (destination: string, category: string) => `${BLOG_DESTINATIONS_PATH}${destination}/${category}/`;
/** Any of the list pages above (they 404 themselves when empty). */
export const isBlogListPath = (path: string) => /^\/blog\/(?:categories|destinations)\/(?:[a-z0-9-]+\/){0,2}$/.test(path);
