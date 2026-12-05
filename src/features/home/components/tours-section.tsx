import { home, type TourCollection } from "@/content/home";
import { shortDuration, tourSlugFromHref } from "@/content/tours/slugs";
import { TourCard } from "@/features/tours/components/tour-card";
import { liveTourCardsBySlug, type TourListCard } from "@/features/tours/server/tours.service";
import { TourCollections } from "./tour-collections";

/**
 * The home page picks which tours each rail shows (`home.snapshot.json`); what a card
 * says (title, photo, duration, price) comes from the tour itself. Tours that aren't
 * published are left out, and a rail with none left is hidden.
 */
async function withLiveTours(collections: TourCollection[]): Promise<TourCollection[]> {
  const live = await liveTourCardsBySlug();
  return collections
    .map((c) => ({
      ...c,
      items: c.items.flatMap((item) => {
        const slug = tourSlugFromHref(item.href);
        if (!slug) return [item];
        const card = live.get(slug);
        return card ? [homeCard(card, item.href)] : [];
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
  };
}

export async function ToursSection() {
  const collections = await withLiveTours(home.tourCollections);
  return (
    <section id="tours" aria-label="Tour packages" className="scroll-mt-24 pb-24 md:pb-36">
      <TourCollections collections={collections} />
    </section>
  );
}

export async function DayToursSection() {
  const [dayTours] = await withLiveTours([home.dayTours]);
  if (!dayTours) return null;

  return (
    <section aria-labelledby="day-tours-title" className="bg-river py-24 text-cloud md:py-36">
      <div className="wrap flex flex-col gap-14 md:gap-20">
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
  );
}
