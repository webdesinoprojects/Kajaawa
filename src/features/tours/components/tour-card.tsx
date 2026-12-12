import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowRightIcon, ClockIcon } from "@/ui/icons";
import { EnquireLink } from "./enquire-link";

/** What a card shows. `href` must already be resolved (see `content/routes.ts`). */
export type TourCardData = {
  title: string;
  href: string;
  image: string | null;
  duration?: string;
  price?: string;
  /** e.g. "Starting From:" — shown before the amount when the source page has it. */
  priceLabel?: string;
  /** e.g. "per person" — shown after the amount when the source page has it. */
  priceUnit?: string;
  /** The tour has no price (a custom package): say so and offer "Send query". */
  priceOnRequest?: boolean;
};

type TourCardProps = {
  tour: TourCardData;
  /** `rail`: fixed width inside a horizontal rail. `grid`: fills its grid cell. */
  layout: "rail" | "grid";
  tone?: "light" | "dark";
  /** Responsive image sizes hint. */
  sizes: string;
};

export function TourCard({ tour, layout, tone = "light", sizes }: TourCardProps) {
  const dark = tone === "dark";
  const muted = dark ? "text-cloud/70" : "text-moss";

  const box = `group relative flex flex-col gap-3 ${layout === "rail" ? "w-[62vw] max-w-[17rem] shrink-0 snap-start sm:w-[16rem]" : "h-full w-full"}`;
  const body = (
    <>
      {/* Square photo, a little rounding on every corner (as the tour cards). */}
      <div className="relative aspect-square overflow-clip rounded-xl bg-river">
        {tour.image ? (
          <Image
            src={tour.image}
            alt=""
            fill
            sizes={sizes}
            draggable={false}
            className="object-cover transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.02]"
          />
        ) : (
          <RippleTile />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5">
        <h3 className="line-clamp-2 min-h-[2lh] font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em]">{tour.title}</h3>
        {tour.duration ? (
          <span className={`inline-flex items-center gap-1.5 text-[0.85rem] ${muted}`}>
            <ClockIcon />
            {tour.duration}
          </span>
        ) : null}
        {tour.price ? (
          <p className="mt-auto flex flex-col items-start pt-1">
            {tour.priceLabel ? <span className={`text-[0.72rem] ${muted}`}>{tour.priceLabel}</span> : null}
            <span className="font-mono text-[1.05rem] font-semibold tabular-nums">
              <span aria-hidden="true">₹</span>
              <span className="sr-only">Rupees </span>
              {tour.price.replace(/^₹\s*/, "")}
            </span>
            {tour.priceUnit ? <span className={`text-[0.7rem] ${muted}`}>{tour.priceUnit}</span> : null}
          </p>
        ) : tour.priceOnRequest ? (
          <p className="mt-auto pt-1 font-display text-[1.05rem] font-semibold">Price on request</p>
        ) : null}
      </div>
    </>
  );

  if (!tour.priceOnRequest) {
    return (
      <a href={tour.href} draggable={false} className={box}>
        {body}
      </a>
    );
  }
  // The button is its own link, so it sits beside the card's link, not inside it.
  return (
    <div className={box}>
      <a href={tour.href} draggable={false} className="flex flex-1 flex-col gap-3">
        {body}
      </a>
      <EnquireLink title={tour.title} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-mandarin px-4 py-2 font-display text-[0.9rem] font-semibold text-ink transition-transform duration-300 ease-out-expo hover:-translate-y-px">
        Send query
        <ArrowRightIcon />
      </EnquireLink>
    </div>
  );
}

/** Shown where the live site has no photo: still water, not a grey placeholder. */
export function RippleTile({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 bg-[repeating-radial-gradient(circle_at_72%_115%,transparent_0_22px,rgb(147_220_198/0.14)_22px_23px),linear-gradient(160deg,var(--color-river),var(--color-river-deep))] transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.02] ${className}`}
    />
  );
}
