import { ATTRACTIONS_PATH } from "@/content/destinations/slugs";
import { DestinationArchive } from "@/features/destinations/components/destination-archive";
import { listAllAttractions } from "@/features/destinations/server/destinations.service";
import { getAttractionsIndexSettings } from "@/features/settings/server/settings.service";
import { AttractionListCard } from "./components/attraction-list-card";

/** /attractions/ (client request, 31 Dec 2026): every attraction, by destination and then all together. */
export async function AttractionArchiveView() {
  const settings = await getAttractionsIndexSettings();
  const { destinations, attractions } = await listAllAttractions(settings.destinations.order);
  return (
    <DestinationArchive
      path={ATTRACTIONS_PATH}
      name="Attractions"
      settings={settings}
      destinations={destinations}
      section="attractions"
      unit={["place", "places"]}
      items={attractions.map((a) => ({ id: a.slug, name: a.name, href: a.href, card: <AttractionListCard key={a.slug} card={a} /> }))}
      columns="grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-4"
      empty="Our places to visit are on their way."
      photos={attractions}
    />
  );
}
