import { BlurImage as Image } from "@/ui/blur-image";
import { resolveSitePath } from "@/content/routes";
import type { DestinationGroup } from "@/content/home";
import { liveAddressOf } from "@/features/links/live-address";
import { liveTitles } from "@/features/links/server/linkable-pages";
import { pagePhotos } from "@/features/links/server/page-photos";
import { picksFromTicks } from "../home-row-picks";
import { listHomeRowPages } from "@/features/pages/server/pages.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowUpRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { RippleTile } from "@/features/tours/components/tour-card";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The home page's rows of photo cards ("Suggested Tourism", "Our Camping Tours"…), in the
 * order of Admin → Home page. Each row shows the cards picked for it there by page search
 * (client request, 19 Dec 2026): any live page, with its own title and photo unless the card
 * has its own. A card whose page isn't live is left out, and a row with no cards left too.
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
  return pageRows
    .map((row, index) => {
      const picks = row.picks ?? picksFromTicks(row, ticks);
      const items = picks.flatMap((pick) => {
        const address = liveAddressOf(pick.href);
        const title = address ? titles.get(address) : undefined;
        if (!address || !title) return [];
        return [{ title: pick.title ?? title, href: pick.href, image: pick.image?.src || photos.get(address)?.src || null }];
      });
      return { id: row.id, index, title: row.title, items };
    })
    .filter((g) => g.items.length > 0);
}

export async function DestinationsSection() {
  const groups = await pageGroups();

  return (
    <PhotoTextScope data={groups}>
    <section aria-label="Destinations" className="flex flex-col gap-12 py-14 md:gap-16 md:py-18">
      {groups.map((group) => (
        // The row's place in the admin's list, for the live preview to find it.
        <div key={group.title} data-home-row={group.index} className="scroll-mt-28">
        <Rail label={group.title} heading={{ id: `row-${group.id}`, title: group.title }}>
          {group.items.map((item) => (
            <a
              key={item.href}
              href={resolveSitePath(item.href)}
              draggable={false}
              className="group relative block aspect-square w-[56vw] max-w-[15rem] shrink-0 snap-start overflow-clip rounded-xl bg-river sm:w-[15rem]"
            >
              {item.image ? (
                <Image src={item.image} alt="" fill sizes="(min-width: 640px) 240px, 56vw" draggable={false} className="object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]" />
              ) : (
                <RippleTile />
              )}
              <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-river-deep/85 via-river-deep/15 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-fog">
                <span className="font-display text-[1.05rem] leading-snug font-semibold tracking-[-0.01em]">{item.title}</span>
                <ArrowUpRightIcon className="shrink-0 transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px" />
              </span>
            </a>
          ))}
        </Rail>
        </div>
      ))}
    </section>
    </PhotoTextScope>
  );
}
