import type { Destination } from "@/content/destinations/schema";
import { TagGroups } from "@/features/experiences/components/tag-groups";
import { liveTitledGroups } from "@/features/links/server/live-links";

/**
 * The extra "Explore …" sections at the bottom of a destination page, under its own
 * Explore links (client request, 15 Dec 2026): each with its own title and link tabs. Links to
 * pages that aren't live are left out, and a section with none left too (17 Dec 2026).
 */
export async function MoreExploreLinks({ sections }: { sections: Destination["moreLinks"] }) {
  const shown = await Promise.all(sections.map(async (s) => ({ title: s.title, groups: await liveTitledGroups(s.groups) })));
  return shown.map((s, i) =>
    s.groups.length ? (
      <div key={`${i}-${s.title}`} className="wrap py-12 md:py-14">
        <TagGroups title={s.title} groups={s.groups} />
      </div>
    ) : null,
  );
}
