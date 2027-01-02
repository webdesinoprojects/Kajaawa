import { THINGS_PATH } from "@/content/destinations/slugs";
import { SECTION_CRUMB_LABEL } from "@/features/breadcrumbs/breadcrumbs";
import { getThingsIndexSettings } from "@/features/settings/server/settings.service";
import { DestinationArchive } from "./components/destination-archive";
import { TourCard } from "./components/tour-card";
import { listAllThings } from "./server/destinations.service";

/** /things-to-do/ (client request, 31 Dec 2026): every thing to do, by destination and then all together, with the cards of a destination's own Things to do page. */
export async function ThingsArchiveView() {
  const settings = await getThingsIndexSettings();
  const { destinations, things } = await listAllThings(settings.destinations.order);
  return (
    <DestinationArchive
      path={THINGS_PATH}
      name={SECTION_CRUMB_LABEL.experiences}
      settings={settings}
      destinations={destinations}
      section="experiences"
      unit={["thing to do", "things to do"]}
      items={things.map((l) => ({
        id: l.id,
        name: l.title,
        href: l.href,
        card: <TourCard key={l.id} listing={l} gallery lazy rowOnPhone sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, (min-width: 640px) 45vw, 42vw" />,
      }))}
      columns="gap-x-5 gap-y-8 sm:grid-cols-2 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4"
      empty="Our things to do are on their way."
      photos={things}
    />
  );
}
