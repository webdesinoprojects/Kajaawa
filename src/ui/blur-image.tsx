"use client";

import Image, { type ImageProps } from "next/image";
import { usePhotoText } from "./photo-text";
import { isUploadPath, uploadLoader } from "./upload-photos";

/**
 * Lightweight atmospheric blur placeholder matching the site's mist/river palette
 * so images never flash blank while loading.
 */
export const BLUR_DATA_URL =
  "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 6'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23b8c9c1'/%3E%3Cstop offset='55%25' stop-color='%23dbe3de'/%3E%3Cstop offset='100%25' stop-color='%239cb5aa'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='8' height='6' fill='url(%23g)'/%3E%3C/svg%3E";

type Props = ImageProps & {
  /** Used only when neither `alt` nor the photo's Gallery description says anything (e.g. the tour's name). */
  altFallback?: string;
};

/**
 * Drop-in `next/image` wrapper that enables a soft blur placeholder by default
 * for all photos across the site. Pass `placeholder="empty"` to opt out (e.g. transparent logos).
 *
 * Image SEO: the description is, in order, the `alt` the page wrote, the photo's
 * Gallery description (PhotoTextScope), then `altFallback`. The Gallery title becomes
 * the photo's tooltip. Images hidden from screen readers (`aria-hidden`) keep their alt.
 */
export function BlurImage({ alt, altFallback, placeholder = "blur", blurDataURL = BLUR_DATA_URL, ...props }: Props) {
  const gallery = usePhotoText(props.src);
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true";
  const shownAlt = alt || (hidden ? "" : gallery?.alt || altFallback || "");
  const title = props.title ?? (!hidden && gallery?.title ? gallery.title : undefined);
  // Photos at the old WordPress addresses keep their own address (Google Images): their
  // WordPress copies for smaller screens, or the file itself; never /_next/image.
  const own = !props.loader && !props.unoptimized && isUploadPath(props.src) ? uploadLoader(props.src, gallery?.size) : undefined;
  const upload = own === undefined ? {} : own ? { loader: own } : { unoptimized: true };
  return (
    <Image
      alt={shownAlt}
      {...upload}
      {...props}
      title={title}
      placeholder={placeholder}
      {...(placeholder === "blur" ? { blurDataURL } : {})}
    />
  );
}
