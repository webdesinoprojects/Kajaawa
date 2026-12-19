import type { CabLocation } from "@/content/cabs/schema";
import { CabCard } from "@/features/destinations/components/result-cards";
import { getThemeLists } from "@/features/settings/server/settings.service";
import { liveCabCards } from "../server/location-cabs";
import { CabLocationPicker, type LocationGroup } from "./cab-location-picker";

/**
 * /cars/'s cab locations (client request, 19 Dec 2026), like /taxi-packages/: a tile for each
 * location from the /cars/ page's list that a published cab page ticks, with how many cabs and
 * the lowest price; a tap shows that location's cab pages as cards, with Trip type chips.
 * Locations no cab page ticks show no tile; with none, the section isn't on the page.
 */
export async function CabLocationsSection({ locations, title }: { locations: readonly CabLocation[]; title: string }) {
  if (!locations.length) return null;
  const [cabs, lists] = await Promise.all([liveCabCards(), getThemeLists()]);
  const groups: LocationGroup[] = locations.flatMap((l) => {
    const here = cabs.filter((c) => c.locations.includes(l.id));
    if (!here.length) return [];
    const used = new Set(here.flatMap((c) => c.themes));
    const fares = here.flatMap((c) => (c.fare ? [c.fare] : []));
    return [
      {
        id: l.id,
        name: l.name,
        image: l.image || here[0]!.image.src,
        from: fares.length ? Math.min(...fares) : 0,
        themes: lists.cabs.filter((t) => used.has(t.id)).map((t) => ({ id: t.id, label: t.name })),
        items: here.map((c) => ({ key: c.slug, themes: c.themes, node: <CabCard cab={c} /> })),
      },
    ];
  });
  if (!groups.length) return null;

  return (
    <section id="cab-locations" aria-labelledby="cab-locations-title" className="flex scroll-mt-28 flex-col gap-6 pt-12 md:gap-8 md:pt-16">
      {/* No page gutter on the section itself: the Trip type chips bring their own (ThemedList). */}
      <h2 id="cab-locations-title" className="wrap font-display text-title font-bold tracking-[-0.03em]">
        {title}
      </h2>
      <CabLocationPicker groups={groups} />
    </section>
  );
}
