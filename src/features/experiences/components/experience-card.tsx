import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import type { ExperienceCard as Card } from "@/content/experiences/schema";
import { experiencePath } from "@/content/experiences/slugs";
import { EnquireLink } from "@/features/tours/components/enquire-link";
import { ArrowRightIcon, ClockIcon, StarIcon } from "@/ui/icons";
import { formatInr } from "../format";

/** Listing card, reused by related rails, location hubs and search results. */
export function ExperienceCard({ card, sizes = "(min-width: 1024px) 28vw, 80vw" }: { card: Card; sizes?: string }) {
  return (
    <article className="group relative flex h-full flex-col gap-4">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-cloud">
        <Image src={card.image.src} alt={card.image.alt} fill sizes={sizes} className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
        {card.badge ? <span className="absolute top-4 left-4 rounded-full bg-mandarin px-3 py-1 label text-ink">{card.badge}</span> : null}
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <span className="truncate label text-moss">
          {card.location.name}, {card.location.region}
        </span>
        <h3 className="line-clamp-2 min-h-[2lh] font-display text-[1rem] leading-snug sm:text-[1.1rem] font-semibold tracking-[-0.01em]">
          <Link href={experiencePath(card.slug)} className="after:absolute after:inset-0 focus-visible:outline-none group-has-focus-visible:underline">
            {card.title}
          </Link>
        </h3>
        <span className="inline-flex items-center gap-1.5 text-[0.85rem] text-moss">
          <ClockIcon />
          {card.duration.label}
        </span>
        <div className="mt-auto flex flex-col items-start gap-1.5 pt-1">
          {card.rating.count ? (
            <span className="flex items-center gap-1 text-[0.9rem]">
              <StarIcon className="text-mandarin" />
              <span className="font-semibold tabular-nums">{card.rating.average.toFixed(1)}</span>
              <span className="text-moss tabular-nums">({card.rating.count})</span>
            </span>
          ) : null}
          {card.fromPrice <= 0 ? (
            <>
              <span className="font-display text-[1.05rem] font-semibold">Price on request</span>
              <EnquireLink title={card.title} className="relative z-10 mt-1 w-full inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-mandarin px-4 py-2 font-display text-[0.9rem] font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px">
                Send query
                <ArrowRightIcon />
              </EnquireLink>
            </>
          ) : (
          <span className="flex flex-col items-start">
            <span className="text-[0.75rem] text-moss">From</span>
            <span className="font-mono font-semibold tabular-nums">
              {card.compareAt && card.compareAt > card.fromPrice ? <s className="block text-[0.8rem] font-normal text-moss">{formatInr(card.compareAt)}</s> : <span aria-hidden="true" className="block text-[0.8rem]">&nbsp;</span>}
              {formatInr(card.fromPrice)}
            </span>
            <span className="text-[0.7rem] text-moss">{card.fromUnit}</span>
          </span>
          )}
        </div>
      </div>
    </article>
  );
}
