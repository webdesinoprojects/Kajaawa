import "server-only";

/**
 * Resolves an original site path to where that page lives today. External links pass through.
 * Every old address stays on this site (21 Dec 2026): this site replaces the WordPress one at
 * launch, so an address it doesn't serve itself (an old one that moved, like
 * /guwahati-to-shillong-cabs/) is sent on by the site's own redirects, never to another domain.
 */
export function resolveSitePath(path: string): string {
  return path;
}
