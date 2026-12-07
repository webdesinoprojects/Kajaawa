import Image from "next/image";
import { resolveSitePath } from "@/content/routes";
import { home, type DestinationGroup } from "@/content/home";
import type { PageCategory } from "@/content/pages/categories";
import { listPageCards } from "@/features/pages/server/pages.service";
import { ArrowUpRightIcon } from "@/ui/icons";
import { Rail } from "@/ui/rail";
import { RippleTile } from "@/features/tours/components/tour-card";

/**
 * The three guide sections, from the database (MOVE_PLAN.md 13.3, agreed with the client
 * 7 Dec 2026): every published page of each kind, in its order (Meghalaya, Shillong,
 * then the rest), each card the page's hero photo and title. A guide published or
 * unpublished in the admin appears or disappears here by itself.
 */
const GUIDE_SECTIONS: { title: string; category: PageCategory }[] = [
  { title: "Suggested Tourism", category: "tourism" },
  { title: "Places to Visit", category: "places_to_visit" },
  { title: "Things to Do", category: "things_to_do" },
];

/** The live site's fixed lists these sections replace: the first takes their place, the other goes. */
const REPLACED = { at: "Suggested Tourism", dropped: "Suggested Things to do in Meghalaya" };

/** The guide sections as link groups; none (logged) if the database can't be read. */
async function guideGroups(): Promise<DestinationGroup[]> {
  try {
    const lists = await Promise.all(GUIDE_SECTIONS.map((g) => listPageCards(g.category)));
    return GUIDE_SECTIONS.map((g, i) => ({
      title: g.title,
      items: lists[i]!.map((card) => ({ title: card.title, href: card.path, image: card.image })),
    })).filter((g) => g.items.length > 0);
  } catch (error) {
    console.error("[home] Could not read the guide pages; their sections are left out:", error);
    return [];
  }
}

/**
 * The homepage's link lists (tourism guides, places to visit, things to do, packages,
 * camping, honeymoon, Arunachal), each as a row of photo cards. The guide sections come
 * from the database; the others are the live site's, word for word, until the home page
 * moves into the admin.
 */
export async function DestinationsSection() {
  const guides = await guideGroups();
  const groups = home.destinationGroups.flatMap((group) => {
    if (group.title === REPLACED.at) return guides;
    if (group.title === REPLACED.dropped) return [];
    return [group];
  });

  return (
    <section aria-label="Destinations" className="flex flex-col gap-20 py-24 md:gap-28 md:py-32">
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
  );
}
