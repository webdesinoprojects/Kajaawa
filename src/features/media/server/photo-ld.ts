import "server-only";
import { siteConfig } from "@/config/site";
import { photoTextFor } from "./photo-text";

/** A photo as pages hold it: an address and, maybe, the page's own description. */
type PagePhoto = { src: string; alt?: string | null };

/** At most this many photos listed per page: the main ones, not every gallery shot. */
const MAX_PHOTOS = 8;

/**
 * Image SEO in structured data: the page as a WebPage whose `primaryImageOfPage` is its
 * main photo (the first), with its other photos in `image`. Each photo is an
 * ImageObject with its full address and its description: the page's own, else the
 * photo's Gallery description; its Gallery title becomes its `name`.
 *
 * `about`: the @id of the page's main thing (a trip, a destination), when it has one.
 * Returns null for a page with no photos.
 */
export async function pagePhotosLd({ url, name, photos, about }: { url: string; name: string; photos: (PagePhoto | string | null | undefined)[]; about?: string }) {
  const seen = new Set<string>();
  const list = photos
    .map((p) => (typeof p === "string" ? { src: p } : p))
    .filter((p): p is PagePhoto => Boolean(p?.src) && !seen.has(p!.src) && Boolean(seen.add(p!.src)))
    .slice(0, MAX_PHOTOS);
  if (!list.length) return null;
  const gallery = await photoTextFor(list.map((p) => p.src));
  const images = list.map((p, i) => {
    const text = gallery[p.src];
    const caption = p.alt?.trim() || text?.alt;
    return {
      "@type": "ImageObject",
      "@id": `${url}#photo-${i + 1}`,
      url: new URL(p.src, siteConfig.url).href,
      contentUrl: new URL(p.src, siteConfig.url).href,
      ...(caption && { caption }),
      ...(text?.title && { name: text.title }),
    };
  });
  return {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    primaryImageOfPage: { "@id": images[0]!["@id"] },
    image: images,
    ...(about && { about: { "@id": about } }),
  };
}
