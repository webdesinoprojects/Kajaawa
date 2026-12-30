import { Fragment } from "react";
import type { DestinationGroup } from "@/content/home";
import { liveAddressOf } from "@/features/links/live-address";
import { liveTitles } from "@/features/links/server/linkable-pages";
import { pagePhotos } from "@/features/links/server/page-photos";
import { picksFromTicks } from "../home-row-picks";
import { listHomeRowPages } from "@/features/pages/server/pages.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { Rail } from "@/ui/rail";
import { HomeAdded } from "./home-added";
import { PhotoCard } from "./photo-card";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The home page's rows of photo cards ("Suggested Tourism", "Our Camping Tours"…), in the
 * order of Admin → Home page. Each row shows the cards picked for it there by page search
 * (client request, 19 Dec 2026): any live page, with its own title and photo unless the card
 * has its own. A card whose page isn't live is left out, and a row with no cards left too. After each
 * row come the sections added there, also when the row itself is empty.
 * A row not switched yet shows the pages that tick it (how it was filled before).
 */
async function pageGroups(): Promise<(DestinationGroup & { id: string; index: number })[]> {
  const { pageRows } = await getHomeSettings();
  const needTicks = pageRows.some((row) => !row.picks);
  const [titles, photos, ticks] = await Promise.all([
    liveTitles(),
    pagePhotos(),
    needTicks
      ? listHomeRowPages().catch((error: unknown) => {
          console.error("[home] Could not read the pages for the photo-card rows; they are left out:", error);
          return [];
        })
      : [],
  ]);
  return pageRows.map((row, index) => {
      const picks = row.picks ?? picksFromTicks(row, ticks);
      const items = picks.flatMap((pick) => {
        const address = liveAddressOf(pick.href);
        const title = address ? titles.get(address) : undefined;
        if (!address || !title) return [];
        return [{ title: pick.title ?? title, href: pick.href, image: pick.image?.src || photos.get(address)?.src || null }];
      });
      return { id: row.id, index, title: row.title, items };
    });
}

export async function DestinationsSection() {
  const groups = await pageGroups();

  return (
    <PhotoTextScope data={groups}>
    <section aria-label="Destinations" className="flex flex-col gap-12 py-14 md:gap-16 md:py-18">
      {groups.map((group) => (
        <Fragment key={group.title}>
          {group.items.length ? (
            // The row's place in the admin's list, for the live preview to find it.
            <div data-home-row={group.index} className="scroll-mt-28">
              <Rail label={group.title} heading={{ id: `row-${group.id}`, title: group.title }}>
                {group.items.map((item) => (
                  <PhotoCard key={item.href} {...item} />
                ))}
              </Rail>
            </div>
          ) : null}
          <HomeAdded after={`row-${group.id}`} />
        </Fragment>
      ))}
    </section>
    </PhotoTextScope>
  );
}
