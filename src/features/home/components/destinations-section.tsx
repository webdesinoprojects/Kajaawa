import { BlurImage as Image } from "@/ui/blur-image";
import { resolveSitePath } from "@/content/routes";
import type { DestinationGroup } from "@/content/home";
import type { HomeSettings } from "@/content/settings/schema";
import type { PageCategory } from "@/content/pages/categories";
import { hiddenPagePaths } from "@/features/pages/components/legacy-page-view";
import { listPageCards } from "@/features/pages/server/pages.service";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { ArrowUpRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { RippleTile } from "@/features/tours/components/tour-card";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

/**
 * The three guide sections, from the database (MOVE_PLAN.md 13.3): every published page
 * of each kind, in its order (Meghalaya, Shillong, then the rest), each card the page's
 * hero photo and title. Their section titles are in the home settings.
 */
const GUIDE_SECTIONS: { key: keyof HomeSettings["guideTitles"]; category: PageCategory }[] = [
  { key: "tourism", category: "tourism" },
  { key: "placesToVisit", category: "places_to_visit" },
  { key: "thingsToDo", category: "things_to_do" },
];

/** The guide sections as link groups; none (logged) if the database can't be read. */
async function guideGroups(titles: HomeSettings["guideTitles"]): Promise<DestinationGroup[]> {
  try {
    const lists = await Promise.all(GUIDE_SECTIONS.map((g) => listPageCards(g.category)));
    return GUIDE_SECTIONS.map((g, i) => ({
      title: titles[g.key],
      items: lists[i]!.map((card) => ({ title: card.title, href: card.path, image: card.image })),
    })).filter((g) => g.items.length > 0);
  } catch (error) {
    console.error("[home] Could not read the guide pages; their sections are left out:", error);
    return [];
  }
}

/**
 * The home page's link rows, each a row of photo cards: first the guide sections, then
 * the rows from the home settings (packages, camping, honeymoon, Arunachal), whose cards
 * have their own short title and photo (decision 10.39). A card whose page isn't
 * published is left out, and so is a row left empty (decision 10.3).
 */
export async function DestinationsSection() {
  const [{ pageRows, guideTitles }, hidden] = await Promise.all([getHomeSettings(), hiddenPagePaths()]);
  const rows = pageRows
    .map((row) => ({ title: row.title, items: row.cards.filter((card) => !hidden.has(card.href)) }))
    .filter((row) => row.items.length > 0);
  const groups: DestinationGroup[] = [...(await guideGroups(guideTitles)), ...rows];

  return (
    <PhotoTextScope data={groups}>
    <section aria-label="Destinations" className="flex flex-col gap-12 py-14 md:gap-16 md:py-18">
      {groups.map((group, g) => (
        <Rail key={group.title} label={group.title} heading={{ id: `dest-group-${g}`, title: group.title }}>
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
