import { BlurImage as Image } from "@/ui/blur-image";
import { resolveSitePath } from "@/content/routes";
import type { DestinationGroup } from "@/content/home";
import { arrange } from "@/features/destinations/arrange";
import { listHomeRowPages } from "@/features/pages/server/pages.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowUpRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { RippleTile } from "@/features/tours/components/tour-card";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The home page's rows of photo cards that open pages ("Suggested Tourism", "Our Camping
 * Tours"…), in the order of Admin → Home page. Each row shows the published pages that tick
 * it (Admin → Pages, decided 15 Dec 2026), in the order arranged for that row; pages not
 * arranged yet come first, newest first. A row with no pages is left out. None (logged) if
 * the database can't be read.
 */
async function pageGroups(): Promise<(DestinationGroup & { id: string })[]> {
  const [{ pageRows }, pages] = await Promise.all([getHomeSettings(), listHomeRowPages().catch((error: unknown) => {
    console.error("[home] Could not read the pages for the photo-card rows; they are left out:", error);
    return [];
  })]);
  return pageRows
    .map((row) => {
      const ticked = pages.filter((p) => p.rows.includes(row.id)).map((p) => ({ ...p, key: p.path }));
      return { id: row.id, title: row.title, items: arrange(ticked, row.order).map((p) => ({ title: p.title, href: p.path, image: p.image })) };
    })
    .filter((g) => g.items.length > 0);
}

export async function DestinationsSection() {
  const groups = await pageGroups();

  return (
    <PhotoTextScope data={groups}>
    <section aria-label="Destinations" className="flex flex-col gap-12 py-14 md:gap-16 md:py-18">
      {groups.map((group) => (
        <Rail key={group.title} label={group.title} heading={{ id: `row-${group.id}`, title: group.title }}>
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
      ))}
    </section>
    </PhotoTextScope>
  );
}
