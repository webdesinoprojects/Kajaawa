import Image, { type ImageProps } from "next/image";

/**
 * Lightweight atmospheric blur placeholder matching the site's mist/river palette
 * so images never flash blank while loading.
 */
export const BLUR_DATA_URL =
  "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 6'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23b8c9c1'/%3E%3Cstop offset='55%25' stop-color='%23dbe3de'/%3E%3Cstop offset='100%25' stop-color='%239cb5aa'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='8' height='6' fill='url(%23g)'/%3E%3C/svg%3E";

/**
 * Drop-in `next/image` wrapper that enables a soft blur placeholder by default
 * for all photos across the site. Pass `placeholder="empty"` to opt out (e.g. transparent logos).
 */
export function BlurImage({ alt, placeholder = "blur", blurDataURL = BLUR_DATA_URL, ...props }: ImageProps) {
  return (
    <Image
      alt={alt}
      {...props}
      placeholder={placeholder}
      {...(placeholder === "blur" ? { blurDataURL } : {})}
    />
  );
}
