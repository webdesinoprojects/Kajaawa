"use client";

/**
 * Package photos: swipeable rail with buttons on phones, 1 large + up to 4 small
 * mosaic on tablet/desktop, opening the shared scrollable + button-navigable lightbox.
 */
import { useState } from "react";
import { BlurImage as Image } from "@/ui/blur-image";
import { GalleryMobileRail, Lightbox, MOSAIC_HEIGHT, type GalleryPhoto } from "@/features/experiences/components/experience-gallery";
import { GridIcon } from "@/ui/icons";

function mosaicGridClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-3 grid-rows-2";
  return "grid-cols-4 grid-rows-2";
}

function mosaicTileClass(index: number, count: number): string {
  if (count <= 1) return "";
  if (count === 2) return "";
  if (count === 3) return index === 0 ? "col-span-2 row-span-2" : "";
  if (count === 4) return index === 0 ? "col-span-2 row-span-2" : index === 1 ? "row-span-2" : "";
  return index === 0 ? "col-span-2 row-span-2" : "";
}

export function PackageGallery({ title, photos }: { title: string; photos: string[] }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const items: GalleryPhoto[] = photos.map((src) => ({ src, alt: "" }));
  const shown = items.slice(0, 5);
  const count = shown.length;

  const show = (i: number) => {
    setIndex(i);
    setOpen(true);
  };

  return (
    <>
      <GalleryMobileRail
        photos={items}
        onOpen={show}
        bleed
        badgeLabel={items.length > 1 ? `All ${items.length} photos` : undefined}
      />

      <div className={`relative hidden gap-2 md:grid ${MOSAIC_HEIGHT} ${mosaicGridClass(count)}`}>
        {shown.map((photo, i) => (
          <button
            key={`${photo.src}-${i}`}
            type="button"
            onClick={() => show(i)}
            aria-label={`Open photo ${i + 1} of ${items.length}`}
            className={`relative cursor-zoom-in overflow-hidden rounded-xl bg-cloud ${mosaicTileClass(i, count)}`}
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              altFallback={i === 0 ? title : undefined}
              fill
              fetchPriority={i === 0 ? "high" : "auto"}
              sizes={i === 0 && count > 1 ? "(min-width: 768px) 50vw, 100vw" : count <= 1 ? "100vw" : "25vw"}
              className="object-cover transition-[scale] duration-700 ease-out-expo hover:scale-[1.02]"
            />
          </button>
        ))}
        {items.length > 1 ? (
          <button
            type="button"
            onClick={() => show(0)}
            className="absolute right-3 bottom-3 inline-flex cursor-pointer items-center gap-2 rounded-full bg-fog/95 px-4 py-2 text-[0.85rem] font-semibold backdrop-blur transition-colors hover:bg-fog"
          >
            <GridIcon />
            All {items.length} photos
          </button>
        ) : null}
      </div>

      <Lightbox photos={items} title={title} open={open} onOpenChange={setOpen} index={index} setIndex={setIndex} />
    </>
  );
}
