import { resolveSitePath } from "@/content/routes";
import type { TourListCard } from "../server/tours.service";
import { Rail } from "@/ui/rail";
import { TourCard } from "./tour-card";

/*
 * What is left of the old tour page's parts. Since 10 Dec 2026 tour pages use the
 * experience page design (tour-as-experience.ts); only the suggested tours rail is
 * still the tours' own.
 */

/* ---- Suggested tours ------------------------------------------------ */

/** "Suggested Tour Packages": cards built from the suggested tours themselves. */
export function RelatedTours({ title, cards }: { title: string; cards: TourListCard[] }) {
  return (
    <section aria-labelledby="related-title" className="flex flex-col gap-12">
      <div className="wrap">
        <h2 id="related-title" data-motion="lines" className="font-display text-display font-bold tracking-[-0.04em] uppercase">
          {title}
        </h2>
      </div>
      <Rail label={title}>
        {cards.map((card) => (
          <TourCard
            key={card.slug}
            layout="rail"
            sizes="(min-width: 640px) 336px, 78vw"
            tour={{
              title: card.title,
              href: resolveSitePath(card.href),
              image: card.image,
              ...(card.duration && { duration: card.duration }),
              ...(card.price && { price: card.price.amount, priceLabel: card.price.label, priceUnit: card.price.unit }),
              priceOnRequest: !card.price,
            }}
          />
        ))}
      </Rail>
    </section>
  );
}
