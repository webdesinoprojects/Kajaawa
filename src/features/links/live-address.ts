/**
 * A saved link's address as the live-page list writes it (client decisions, 17 Dec 2026): a path
 * with a slash at both ends, without "?…" or "#…" ("/tours/x/#itinerary" → "/tours/x/"). Anything
 * that isn't a path of this site (another website, "tel:", "#…") is null: links are picked from
 * the site's own pages now, so such a link has no live page and is hidden. Pure.
 */
export function liveAddressOf(href: string): string | null {
  const path = href.trim().replace(/[?#].*$/, "");
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  return path.endsWith("/") ? path : `${path}/`;
}
