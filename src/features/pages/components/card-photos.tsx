"use client";

/**
 * Photos flipped through like the destination tour cards: a strip that follows the
 * finger and snaps, dots that track it, arrows on hover (desktop). Used by the package
 * cards (a photo opens the package) and the places on "places to visit" pages.
 */
import { useRef, useState } from "react";
import { PhotoDots } from "@/features/destinations/components/photo-dots";
import { ArrowLeftIcon, ArrowRightIcon } from "@/ui/icons";
import { BlurImage as Image } from "@/ui/blur-image";
import { PhotoCaption } from "@/ui/photo-text";

const ARROW = "pointer-events-auto grid size-9 cursor-pointer place-items-center rounded-full bg-fog/90 text-ink backdrop-blur transition-colors hover:bg-fog";

type Photo = { src: string; alt?: string; caption?: string };

/** Fills its parent, which must be `relative` and have the class `group`. */
export function CardPhotos({ photos, href, sizes, onIndex }: { photos: Photo[]; href?: string; sizes: string; onIndex?: (index: number) => void }) {
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const many = photos.length > 1;
  const go = (to: number) => {
    const el = strip.current;
    if (!el) return;
    el.scrollTo({ left: ((to + photos.length) % photos.length) * el.clientWidth, behavior: "smooth" });
  };

  return (
    <>
      {/* With `href`, the photo links are hidden from screen readers; the title link is the real one. */}
      <div
        ref={strip}
        onScroll={(e) => {
          const el = e.currentTarget;
          const to = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          setIndex(to);
          onIndex?.(to);
        }}
        className={`scrollbar-none absolute inset-0 z-[6] flex ${many ? "snap-x snap-mandatory overflow-x-auto overscroll-x-contain" : "overflow-clip"}`}
      >
        {photos.map((photo, i) => {
          // Only the photos next to the one shown are fetched ahead.
          const image =
            i <= index + 1 ? (
              <Image src={photo.src} alt={href ? "" : (photo.alt ?? "")} fill sizes={sizes} className="object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.02]" />
            ) : null;
          const slide = "relative block h-full w-full shrink-0 snap-center snap-always overflow-hidden";
          return href ? (
            <a key={`${photo.src}-${i}`} href={href} tabIndex={-1} aria-hidden="true" draggable={false} className={slide}>
              {image}
            </a>
          ) : (
            <div key={`${photo.src}-${i}`} className={slide}>
              {image}
            </div>
          );
        })}
      </div>
      {many ? (
        <>
          <span className="absolute inset-x-0 bottom-3 z-20 flex justify-center">
            <PhotoDots count={photos.length} index={index} onGo={go} />
          </span>
          <span className="pointer-events-none absolute inset-x-3 top-1/2 z-20 hidden -translate-y-1/2 justify-between opacity-0 transition-opacity duration-300 group-hover:opacity-100 has-focus-visible:opacity-100 md:flex">
            <button type="button" aria-label="Previous photo" onClick={() => go(index - 1)} className={ARROW}>
              <ArrowLeftIcon />
            </button>
            <button type="button" aria-label="Next photo" onClick={() => go(index + 1)} className={ARROW}>
              <ArrowRightIcon />
            </button>
          </span>
        </>
      ) : null}
    </>
  );
}

/** A place's photos in their own frame, on the left under the place's title (client request, 19 Dec 2026), with the shown photo's caption under it. */
export function PlacePhotos({ photos }: { photos: Photo[] }) {
  const [index, setIndex] = useState(0);
  const shown = photos[index] ?? photos[0];
  if (!shown) return null;
  return (
    <figure className="flex w-full max-w-[30rem] flex-col gap-1.5">
      <div className="group relative aspect-[16/10] overflow-clip rounded-xl bg-river">
        <CardPhotos photos={photos} sizes="(min-width: 560px) 480px, 100vw" onIndex={setIndex} />
      </div>
      <PhotoCaption src={shown.src} caption={shown.caption} className="text-[0.82rem] text-moss" />
    </figure>
  );
}
