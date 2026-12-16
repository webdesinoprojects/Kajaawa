import type { Destination } from "@/content/destinations/schema";
import { resolveSitePath } from "@/content/routes";
import { TagGroups } from "@/features/experiences/components/tag-groups";

/**
 * The extra "Explore …" sections at the bottom of a destination page, under its own
 * Explore links (client request, 15 Dec 2026): each with its own title and link tabs.
 */
export function MoreExploreLinks({ sections }: { sections: Destination["moreLinks"] }) {
  return sections.map((s, i) => (
    <div key={`${i}-${s.title}`} className="wrap py-12 md:py-14">
      <TagGroups title={s.title} groups={s.groups.map((g) => ({ title: g.title, links: g.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }))} />
    </div>
  ));
}
