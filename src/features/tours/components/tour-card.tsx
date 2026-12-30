import { BlurImage as Image } from "@/ui/blur-image";
import { ClockIcon } from "@/ui/icons";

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
  /** The tour has no price (a custom package): the card says "Price on request". */
  priceOnRequest?: boolean;
  /** What the page is ("Tour", "Taxi package"), over the title, in a row that mixes kinds. */
  kind?: string;
  /** The first of its labels with a badge (Admin → Labels), on the photo. */
  badge?: string;
};

type TourCardProps = {
  tour: TourCardData;
  /** `rail`: fixed width inside a horizontal rail. `grid`: fills its grid cell. */
  layout: "rail" | "grid";
  tone?: "light" | "dark";
  /** A smaller, shorter rail card: the card rows on content pages. */
  compact?: boolean;
  /** Responsive image sizes hint. */
  sizes: string;
};

export function TourCard({ tour, layout, tone = "light", compact = false, sizes }: TourCardProps) {
  const dark = tone === "dark";
  const muted = dark ? "text-cloud/70" : "text-moss";

  const rail = compact ? "w-[46vw] max-w-[13rem] shrink-0 snap-start sm:w-[13rem]" : "w-[62vw] max-w-[17rem] shrink-0 snap-start sm:w-[16rem]";
  const box = `group relative flex flex-col ${compact ? "gap-2" : "gap-3"} ${layout === "rail" ? rail : "h-full w-full"}`;
  const body = (
    <>
      {/* Square photo (4:3 on compact cards), a little rounding on every corner. */}
      <div className={`relative overflow-clip rounded-xl bg-river ${compact ? "aspect-[4/3]" : "aspect-square"}`}>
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
        {tour.badge ? <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-mandarin px-3 py-1 label text-ink">{tour.badge}</span> : null}
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "gap-0.5" : "gap-1.5"}`}>
        {tour.kind ? <span className={`label ${dark ? "text-jade" : "text-mandarin"}`}>{tour.kind}</span> : null}
        <h3 className={`line-clamp-2 min-h-[2lh] font-display leading-snug font-semibold tracking-[-0.01em] ${compact ? "text-[0.92rem]" : "text-[1.05rem]"}`}>{tour.title}</h3>
        {tour.duration ? (
          <span className={`inline-flex items-center gap-1.5 text-[0.85rem] ${muted}`}>
            <ClockIcon />
            {tour.duration}
          </span>
        ) : null}
        {tour.price ? (
          <p className={`mt-auto flex pt-1 ${compact ? "flex-wrap items-baseline gap-x-1" : "flex-col items-start"}`}>
            {tour.priceLabel ? <span className={`text-[0.72rem] ${compact ? "w-full " : ""}${muted}`}>{tour.priceLabel}</span> : null}
            <span className={`font-mono font-semibold tabular-nums ${compact ? "text-[0.95rem]" : "text-[1.05rem]"}`}>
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

  return (
    <a href={tour.href} draggable={false} className={box}>
      {body}
    </a>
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
