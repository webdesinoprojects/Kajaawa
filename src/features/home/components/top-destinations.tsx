import { destinationPath } from "@/content/destinations/slugs";
import { liveAddressOf } from "@/features/links/live-address";
import { liveTitles } from "@/features/links/server/linkable-pages";
import { pagePhotos } from "@/features/links/server/page-photos";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { Rail } from "@/ui/rail";
import { PhotoCard } from "./photo-card";

/**
 * "Top destinations", before the home page's film (client request, 29 Dec 2026): the destinations
 * picked in Admin → Home page, each with its own name and first photo. A destination that isn't
 * published is left out; with none, the section is hidden.
 */
export async function TopDestinations() {
  const [{ topDestinations }, titles, photos] = await Promise.all([getHomeSettings(), liveTitles(), pagePhotos()]);
  const cards = topDestinations.picks.flatMap((slug) => {
    const href = destinationPath(slug);
    const address = liveAddressOf(href);
    const title = address ? titles.get(address) : undefined;
    return address && title ? [{ title, href, image: photos.get(address)?.src ?? null }] : [];
  });
  if (!cards.length) return null;
  return (
    <PhotoTextScope data={cards}>
      <div id="top-destinations" className="mt-12 scroll-mt-28 max-md:pb-2 md:mt-14">
        <Rail label={topDestinations.title} heading={{ id: "top-destinations-title", title: topDestinations.title }}>
          {cards.map((card) => (
            <PhotoCard key={card.href} {...card} />
          ))}
        </Rail>
      </div>
    </PhotoTextScope>
  );
}
