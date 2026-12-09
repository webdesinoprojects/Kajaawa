/** Blog addresses. No server-only imports: the proxy and the served-paths list use it. */
export const blogPath = (slug: string) => `/blog/${slug}/`;
export const isBlogPostPath = (path: string) => /^\/blog\/[a-z0-9-]+\/$/.test(path);
