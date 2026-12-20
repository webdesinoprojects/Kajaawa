"use client";

import { createContext, use } from "react";

/**
 * Each photo's description (alt text) and title from the Gallery, by its address, for
 * the photos on the current page. Filled on the server (PhotoTextScope); BlurImage reads
 * it so a photo whose page left its description empty still says what it shows.
 * Outside a scope (admin screens) the map is empty and photos keep the alt they are given.
 */
export type PhotoTextMap = Record<string, PhotoText>;
/** `size`: an admin upload's width and height, so BlurImage knows its smaller copies (upload-photos.ts). */
export type PhotoText = { alt: string; title: string; size?: { width: number; height: number } };

const PhotoTextContext = createContext<PhotoTextMap>({});

export function PhotoTextProvider({ value, children }: { value: PhotoTextMap; children: React.ReactNode }) {
  // Nested scopes (a page section with its own) add to the outer one.
  const outer = use(PhotoTextContext);
  return <PhotoTextContext value={Object.keys(outer).length ? { ...outer, ...value } : value}>{children}</PhotoTextContext>;
}

/** The Gallery's text for this address, if it has any. */
export function usePhotoText(src: unknown): PhotoText | undefined {
  const map = use(PhotoTextContext);
  return typeof src === "string" ? map[src] : undefined;
}

/**
 * The caption under a photo: the page's own, else the photo's Gallery title, else none.
 */
export function PhotoCaption({ src, caption, className }: { src: string; caption?: string | null; className?: string }) {
  const gallery = usePhotoText(src);
  const text = caption || gallery?.title;
  return text ? <figcaption className={className}>{text}</figcaption> : null;
}
