import type { Experience } from "@/content/experiences/schema";
import type { ContentBlock, InlineRun, Tour } from "@/content/tours/schema";

/**
 * A tour drawn with the experience page's design (client decision, 10 Dec 2026: tours and
 * experiences look the same and share /tours/<slug>/; the admin tags which is which).
 * Tours stay tours in the database and in the admin; this turns one into the shape the
 * experience components read, every time it is shown. Pure and free of server-only imports.
 */

const text = (runs: InlineRun[]) => runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();

/** A block of free text as plain lines (lists become one line per item, tables one line per row). */
function lines(blocks: ContentBlock[]): string[] {
  return blocks.flatMap((b) => {
    switch (b.type) {
      case "p":
        return [text(b.content)];
      case "list":
        return b.items.map((i) => text(i));
      case "fact":
        return [`${b.label}: ${b.value}`];
      case "heading":
      case "label":
        return [b.text];
      case "table":
        return b.rows.map((r) => r.join(" · "));
    }
  }).filter(Boolean);
}

/** The stop a plain-text itinerary line becomes on the experience timeline. */
const stop = (title: string, noteText?: string) => ({ title, kind: "visit" as const, tags: [] as string[], ...(noteText ? { text: noteText } : {}) });

/** The card's include words → the icon row's icons (unknown words get a tick). */
const INCLUDE_FACT: Record<string, Experience["facts"][number]["icon"]> = {
  hotel: "hotel",
  transportation: "pickup",
  breakfast: "breakfast",
  camping: "camping",
  sightseeing: "sightseeing",
  activities: "activities",
};

export function tourAsExperience(tour: Tour): Experience {
  const days = tour.itinerary.length
    ? tour.itinerary.map((d, i) => {
        const items = d.items.length ? d.items : [d.title ?? `Day ${i + 1}`];
        const notes = d.notes.join(" ");
        return { title: d.title?.trim() || `Day ${i + 1}`, stops: items.map((item, n) => stop(item, n === items.length - 1 && notes ? notes : undefined)), attractions: d.attractions };
      })
    : [{ title: tour.duration?.value || "Your trip", stops: [stop(tour.title)], attractions: [] }];

  const online = tour.price.onlineBooking;
  const anyPriced = tour.price.tiers.some((t) => t.amount != null);
  // A stop's picked hotels go along (Admin → Hotels, 16 Dec 2026); `name` is its typed line until the page shows the hotels themselves.
  const stays = (t: Tour["price"]["tiers"][number]) =>
    t.stays.map((s) => ({ place: s.place, name: s.names, images: [] as { src: string; alt: string }[], hotels: s.hotels, similar: s.similar }));
  // A package per price; with no price at all, the unpriced packages are shown to ask about.
  // The id carries the package's place in the tour's price list: booking names it by that.
  const shown = tour.price.tiers.map((t, index) => ({ t, index })).filter(({ t }) => (anyPriced ? t.amount != null : true));

  const packages: Experience["packages"] = shown.length
    ? shown.map(({ t, index }) => ({
        id: `tier-${index}`,
        name: t.name?.trim() || "Package",
        summary: t.description?.trim() || undefined,
        chips: online && t.amount != null ? ["Book with a 30% advance"] : [],
        pricingMode: "per-unit" as const,
        askGroupSize: true,
        onlineBooking: online && t.amount != null,
        priceOptions: [{ id: "person", label: t.unit?.replace(/^per\s+/i, "").replace(/^./, (c) => c.toUpperCase()) || "Traveller", guests: { min: 1, max: 1 }, price: t.amount ?? 0 }],
        itinerary: days,
        hotels: stays(t),
      }))
    : [
        {
          id: "tier-quote",
          name: "Custom quote",
          chips: [],
          pricingMode: "per-unit" as const,
          askGroupSize: true,
          onlineBooking: false,
          priceOptions: [{ id: "person", label: "Traveller", guests: { min: 1, max: 1 }, price: 0 }],
          itinerary: days,
          hotels: [],
        },
      ];

  const cover = tour.gallery[0] ?? (tour.card.image ? { src: tour.card.image, alt: "" } : null);
  const overview = lines(tour.overview);
  // One rating everywhere (client decision, 12 Dec 2026): the card's typed rating.
  const rating = tour.card.rating ?? { average: 0, count: 0 };

  return {
    slug: tour.slug,
    title: tour.title,
    labels: tour.labels,
    destinations: tour.destinations,
    // Experience themes are the tour's Things to do themes; its tour themes are the Tours page's.
    themes: tour.thingsThemes,
    toursThemes: tour.themes,
    attractions: tour.attractions,
    pages: tour.pages,
    showOn: tour.showOn,
    seo: { title: tour.seo.title, description: tour.seo.description },
    // Tours have no single place; the hero leaves the place out when it is empty.
    location: { name: "", region: "" },
    categories: [],
    duration: { type: "multi", label: tour.duration?.value ?? "" },
    rating: { average: rating.average, count: rating.count, breakdown: [] },
    gallery: tour.gallery.length ? tour.gallery : cover ? [cover] : [{ src: "/media/placeholder.jpg", alt: tour.title }],
    facts: [
      ...(tour.duration?.value ? [{ icon: "duration" as const, title: tour.duration.value, text: "" }] : []),
      // The card's icons (Hotel, Breakfast…), typed once in the Card section.
      ...tour.card.includes.map((word) => ({ icon: INCLUDE_FACT[word.trim().toLowerCase()] ?? ("included" as const), title: word, text: "" })),
      ...(online && anyPriced ? [{ icon: "pay-later" as const, title: "Book with a 30% advance", text: "" }] : []),
    ],
    summary: tour.card.summary ?? overview[0] ?? tour.title,
    highlights: tour.highlights,
    description: overview,
    includes: tour.inclusions?.included ?? [],
    excludes: tour.inclusions?.excluded ?? [],
    notSuitableFor: [],
    importantInfo: tour.goodToKnow.map((s) => ({ title: s.title || "Good to know", items: lines(s.blocks) })).filter((s) => s.items.length),
    packages,
    // Filled by the page from Admin → Reviews (15 Dec 2026); the tour's own old list is no longer read.
    reviews: [],
    faqs: (tour.faq?.items ?? []).map((f) => ({ question: f.question, answer: text(f.answer) })),
    related: [],
    tagGroups: [],
  };
}
