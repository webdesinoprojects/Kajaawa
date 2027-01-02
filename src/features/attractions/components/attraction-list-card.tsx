import Link from "next/link";
import type { AttractionListCard as Card } from "@/features/destinations/server/destinations.service";
import { BlurImage as Image } from "@/ui/blur-image";
import { PinIcon } from "@/ui/icons";

/** One attraction on /attractions/: photo, name and the place staff typed, with a pin. The whole card opens its page. */
export function AttractionListCard({ card }: { card: Card }) {
  return (
    <article className="group/card relative flex h-full flex-col gap-2.5 sm:gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-cloud">
        <Image
          src={card.image.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 24vw, (min-width: 640px) 31vw, 46vw"
          className="object-cover transition-[scale] duration-700 ease-out-expo group-hover/card:scale-[1.04]"
        />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="line-clamp-2 font-display text-[1rem] leading-snug font-semibold tracking-[-0.01em] sm:text-[1.1rem]">
          <Link href={card.href} className="decoration-mandarin decoration-2 underline-offset-4 after:absolute after:inset-0 after:z-[5] focus-visible:outline-none group-hover/card:underline group-has-focus-visible/card:underline">
            {card.name}
          </Link>
        </h3>
        {card.place ? (
          <p className="flex items-start gap-1 text-[0.85rem] leading-snug text-moss">
            <PinIcon className="mt-[0.15em] shrink-0 text-[1.05em] text-mandarin" />
            <span className="line-clamp-2 min-w-0">{card.place}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}
