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

export function tourAsExperience(tour: Tour): Experience {
  const sections = tour.main;
  const itinerary = sections.find((s) => s.kind === "itinerary");
  const hotels = sections.find((s) => s.kind === "hotels");
  const highlights = sections.find((s) => s.kind === "highlights");
  const generic = sections.filter((s) => s.kind === "generic");
  const overview = generic.find((s) => /overview/i.test(s.title)) ?? generic[0];

  const days = itinerary?.days.length
    ? itinerary.days.map((d, i) => {
        const items = d.items.length ? d.items : [d.title ?? `Day ${i + 1}`];
        const notes = d.notes.join(" ");
        return { title: d.title?.trim() || `Day ${i + 1}`, stops: items.map((item, n) => stop(item, n === items.length - 1 && notes ? notes : undefined)) };
      })
    : [{ title: tour.duration?.value || "Your trip", stops: [stop(tour.title)] }];

  const priced = tour.price.tiers.flatMap((t, index) => (t.amount != null ? [{ ...t, index, amount: t.amount }] : []));
  const staysOf = (name: string | undefined) => {
    const tier = hotels?.tiers.find((h) => h.name.trim().toLowerCase() === (name ?? "").trim().toLowerCase()) ?? (hotels?.tiers.length === 1 ? hotels.tiers[0] : undefined);
    return (tier?.stays ?? []).map((s) => ({ place: s.place, name: s.names, images: [] as { src: string; alt: string }[] }));
  };
  const online = tour.price.onlineBooking;

  const packages: Experience["packages"] = priced.length
    ? priced.map((t) => ({
        // The id carries the tier's place in the tour's price list: booking names the price by it.
        id: `tier-${t.index}`,
        name: t.name?.trim() || "Package",
        chips: online ? ["Book with a 30% advance"] : [],
        pricingMode: "per-unit" as const,
        askGroupSize: true,
        onlineBooking: online,
        priceOptions: [{ id: "person", label: t.unit?.replace(/^per\s+/i, "").replace(/^./, (c) => c.toUpperCase()) || "Traveller", guests: { min: 1, max: 1 }, price: t.amount }],
        itinerary: days,
        hotels: staysOf(t.name),
      }))
    : [
        {
          id: "tier-quote",
          name: "Custom quote",
          chips: [],
          summary: "Price on request",
          pricingMode: "per-unit" as const,
          askGroupSize: true,
          onlineBooking: false,
          priceOptions: [{ id: "person", label: "Traveller", guests: { min: 1, max: 1 }, price: 0 }],
          itinerary: days,
          hotels: staysOf(undefined),
        },
      ];

  const reviews = tour.reviews?.items ?? [];
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
  const cover = tour.gallery[0] ?? (tour.card.image ? { src: tour.card.image, alt: tour.title } : null);

  return {
    slug: tour.slug,
    title: tour.title,
    seo: { title: tour.seo.title, description: tour.seo.description },
    // Tours have no single place; the hero leaves the place out when it is empty.
    location: { name: "", region: "" },
    categories: [],
    duration: { type: "multi", label: tour.duration?.value ?? "" },
    rating: { average, count: reviews.length, breakdown: [] },
    gallery: tour.gallery.length ? tour.gallery : cover ? [cover] : [{ src: "/media/placeholder.jpg", alt: tour.title }],
    facts: [
      ...(tour.duration?.value ? [{ icon: "duration" as const, title: tour.duration.value, text: "" }] : []),
      ...(online && priced.length ? [{ icon: "pay-later" as const, title: "Book with a 30% advance", text: "" }] : []),
      { icon: "confirm" as const, title: "Planned by local experts", text: "" },
    ],
    summary: tour.card.summary ?? (overview ? lines(overview.blocks)[0] : undefined) ?? tour.title,
    highlights: highlights?.items ?? [],
    description: overview ? lines(overview.blocks) : [],
    includes: tour.inclusions?.included ?? [],
    excludes: tour.inclusions?.excluded ?? [],
    notSuitableFor: [],
    importantInfo: [...generic.filter((s) => s !== overview), ...tour.policies]
      .map((s) => ({ title: s.title || "Good to know", items: lines(s.blocks) }))
      .filter((s) => s.items.length),
    packages,
    reviews: reviews.map((r) => ({ name: r.name, date: "", rating: Math.min(5, Math.max(1, r.rating)), text: r.text })),
    faqs: (tour.faq?.items ?? []).map((f) => ({ question: f.question, answer: text(f.answer) })),
    related: [],
    tagGroups: [],
  };
}
