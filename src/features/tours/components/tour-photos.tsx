"use client";

/**
 * The tour's photo rail. Tapping a photo opens it full screen (the same viewer as
 * the experience pages: swipe / arrows, thumbnails, Back closes it).
 */
import { BlurImage as Image } from "@/ui/blur-image";
import { useState } from "react";
import { Lightbox } from "@/features/experiences/components/experience-gallery";
import { Rail } from "@/ui/rail";
import { LEAF } from "@/ui/shape";

type Photo = { src: string; alt: string };

export function TourPhotos({ photos, title }: { photos: Photo[]; title: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  return (
    <>
      <Rail label={`${title} photos`}>
        {photos.map((photo, i) => (
          <button
            key={photo.src}
            type="button"
            onClick={() => {
              setIndex(i);
              setOpen(true);
            }}
            aria-label={`Open photo ${i + 1}: ${photo.alt}`}
            className={`group relative aspect-[4/3] w-[78vw] max-w-[26rem] shrink-0 cursor-zoom-in snap-start overflow-clip sm:w-[24rem] ${LEAF}`}
          >
            <Image
              src={photo.src}
              alt=""
              fill
              sizes="(min-width: 640px) 384px, 78vw"
              draggable={false}
              className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]"
            />
          </button>
        ))}
      </Rail>
      <Lightbox photos={photos} title={title} open={open} onOpenChange={setOpen} index={index} setIndex={setIndex} />
    </>
  );
}
