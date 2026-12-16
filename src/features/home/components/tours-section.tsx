import type { TourCollection } from "@/content/home";
import { resolveSitePath } from "@/content/routes";
import { shortDuration, tourPath } from "@/content/tours/slugs";
import { TourCard } from "@/features/tours/components/tour-card";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { TourCollections } from "./tour-collections";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The home page's settings pick which tours each rail shows; what a card says (title,
 * photo, duration, price) comes from the tour itself. Tours that aren't published are
 * left out, and a rail with none left is hidden.
 */
async function withLiveTours(rows: { title: string; tours: string[] }[]): Promise<TourCollection[]> {
  const live = await liveTourCardsBySlug();
  return rows
    .map((row) => ({
      title: row.title,
      items: row.tours.flatMap((slug) => {
        const card = live.get(slug);
        return card ? [homeCard(card, resolveSitePath(tourPath(slug)))] : [];
      }),
    }))
    .filter((c) => c.items.length > 0);
}

/** The home cards' short form: "10D/9N" and the amount only. */
function homeCard(card: TourListCard, href: string): TourCollection["items"][number] {
  return {
    title: card.title,
    href,
    image: card.image,
    ...(card.duration && { duration: shortDuration(card.duration) }),
    ...(card.price && { price: card.price.amount }),
    priceOnRequest: !card.price,
    ...(card.badge && { badge: card.badge }),
  };
}

export async function ToursSection() {
  const collections = await withLiveTours((await getHomeSettings()).tourRows);
  return (
    <PhotoTextScope data={collections}>
    <section id="tours" aria-label="Tour packages" className="scroll-mt-24 pb-14 md:pb-20">
      <TourCollections collections={collections} />
    </section>
    </PhotoTextScope>
  );
}

export async function DayToursSection() {
  const [dayTours] = await withLiveTours([(await getHomeSettings()).dayTours]);
  if (!dayTours) return null;

  return (
    <PhotoTextScope data={dayTours}>
    <section id="day-tours" aria-labelledby="day-tours-title" className="scroll-mt-24 bg-river py-14 text-cloud md:py-20">
      <div className="wrap flex flex-col gap-10 md:gap-12">
        <h2
          id="day-tours-title"
          data-motion="lines"
          className="max-w-[12ch] font-display text-display font-bold tracking-[-0.04em] uppercase"
        >
          {dayTours.title}
        </h2>

        <ul className="grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 lg:grid-cols-5">
          {dayTours.items.map((tour) => (
            <li key={tour.href} data-motion="rise" className="min-w-0">
              <TourCard tour={tour} layout="grid" tone="dark" sizes="(min-width: 1024px) 18vw, 46vw" />
            </li>
          ))}
        </ul>
      </div>
    </section>
    </PhotoTextScope>
  );
}
