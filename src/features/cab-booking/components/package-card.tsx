/**
 * A sightseeing taxi package as a card: cover, duration badge (2N / 3D),
 * places covered, "Starting from ₹X per cab", View details.
 */
import { BlurImage as Image } from "@/ui/blur-image";
import Link from "next/link";
import type { TaxiPackage } from "@/content/cab-booking/schema";
import { formatInr } from "@/features/experiences/format";
import { EnquireLink } from "@/features/tours/components/enquire-link";
import { ArrowRightIcon, ClockIcon } from "@/ui/icons";
import { packagePath } from "../search";

export const durationBadge = (p: Pick<TaxiPackage, "days" | "nights">) => (p.nights ? `${p.nights}N / ${p.days}D` : `${p.days} Day${p.days > 1 ? "s" : ""}`);

export function PackageCard({ pkg, from, sizes = "(min-width: 640px) 280px, 46vw" }: { pkg: TaxiPackage; from: number; sizes?: string }) {
  return (
    <article className="group relative flex h-full flex-col gap-3">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-cloud">
        <Image src={pkg.cover} alt="" fill sizes={sizes} className="object-cover transition-[scale] duration-700 ease-out-expo group-hover:scale-[1.02]" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <h3 className="line-clamp-2 min-h-[2lh] font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em]">
          <Link href={packagePath(pkg.slug)} className="after:absolute after:inset-0 focus-visible:outline-none group-has-focus-visible:underline">
            {pkg.title}
          </Link>
        </h3>
        <p className="line-clamp-1 text-[0.85rem] text-moss">{pkg.places.join(" › ")}</p>
        <span className="inline-flex items-center gap-1.5 text-[0.85rem] text-moss">
          <ClockIcon />
          {durationBadge(pkg)}
        </span>
        {from <= 0 ? (
          <div className="mt-auto flex flex-col gap-2 pt-2">
            <span className="font-display text-[1.05rem] font-semibold">Price on request</span>
            <EnquireLink title={pkg.title} className="relative z-10 inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-mandarin px-4 py-2 font-display text-[0.9rem] font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px">
              Send query
              <ArrowRightIcon />
            </EnquireLink>
          </div>
        ) : (
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <span className="flex flex-col">
            <span className="text-[0.72rem] text-moss">Starting from</span>
            <span className="font-mono text-[1.05rem] font-semibold tabular-nums">
              {formatInr(from)} <span className="font-sans text-[0.72rem] font-normal text-moss">per cab</span>
            </span>
          </span>
          {/* Phones show two cards a row: the whole card is the link, so this label hides there. */}
          <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-medium max-sm:hidden">
            View details
            <ArrowRightIcon className="transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5" />
          </span>
        </div>
        )}
      </div>
    </article>
  );
}
