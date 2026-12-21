import Link from "next/link";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowRightIcon, PinIcon } from "@/ui/icons";
import type { PlaceRowCard } from "../server/destinations.service";

/**
 * An attraction in an Attractions page row (client decisions, 21 Dec 2026): the same shape as the
 * tour cards beside it (TourCard, rail): square photo, the name where the title is, its short line
 * where the route and length are, and "View place →" where the price is. Opens its page.
 */
export function PlaceRowCard({ place, sizes }: { place: PlaceRowCard; sizes?: string }) {
  return (
    <article className="group/card relative flex h-full flex-col gap-4 short:gap-2">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-cloud short:aspect-[16/10]">
        <Image src={place.image.src} alt="" fill sizes={sizes} className="object-cover transition-[scale] duration-700 ease-out-expo group-hover/card:scale-[1.04]" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-river-deep/45 to-transparent" />
        <span className="pointer-events-none absolute top-4 left-4 inline-flex items-center gap-1 rounded-full bg-fog/90 px-3 py-1 label text-ink backdrop-blur">
          <PinIcon />
          Place to visit
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 short:gap-1">
        <h3 className="line-clamp-3 min-h-[3lh] font-display text-[1rem] leading-snug font-semibold tracking-[-0.01em]">
          <Link href={place.href} className="after:absolute after:inset-0 after:z-[5] focus-visible:outline-none group-has-focus-visible/card:underline">
            {place.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-[0.85rem] leading-snug text-moss">{place.text}</p>
        <div className="mt-auto flex items-center gap-2 pt-2 short:pt-1">
          <span className="font-display text-[1rem] font-semibold">View place</span>
          <ArrowRightIcon className="text-mandarin transition-transform duration-500 ease-out-expo group-hover/card:translate-x-0.5" />
        </div>
      </div>
    </article>
  );
}
