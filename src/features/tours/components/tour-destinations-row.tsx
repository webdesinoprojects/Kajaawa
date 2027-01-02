import { destinationToursPath } from "@/content/destinations/slugs";
import { DestinationCardsRow } from "@/features/destinations/components/destination-cards-row";
import type { TourDestinationCard } from "@/features/destinations/server/destinations.service";
import { formatPrice } from "@/features/experiences/format";

/**
 * The row of destination cards at the top of /tours/ (client request, 16 Dec 2026): a big
 * photo per destination with its name, how many tours it has and its lowest price. A card
 * opens the destination's own Tours page (/destinations/<slug>/tours/), which lists them.
 * Hidden when no destination has tours. Its title is the page's main heading: "OUR TOURS" is no
 * longer shown above it (client request, 16 Dec 2026).
 */
export function TourDestinationsRow({ cards, title, text }: { cards: TourDestinationCard[]; title: string; text?: string }) {
  return (
    <DestinationCardsRow
      id="tour-destinations-title"
      title={title}
      text={text}
      cards={cards.map((card) => ({
        slug: card.slug,
        name: card.name,
        image: card.image,
        href: destinationToursPath(card.slug),
        count: `${card.tourCount} ${card.tourCount === 1 ? "tour" : "tours"}`,
        ...(card.fromPrice > 0 && { note: `from ${formatPrice(card.fromPrice)}` }),
      }))}
    />
  );
}
