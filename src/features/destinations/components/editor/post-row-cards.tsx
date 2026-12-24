"use client";

/**
 * A destination page's itineraries and travel guides rows in its editor (16 Dec 2026): the
 * row's title and the order of its blog posts. Which posts are in a row is chosen in each
 * post (Admin → Blog → Settings: category, destinations, "Show on"); here, as with tours,
 * they are only arranged.
 */
import { ADMIN_PATHS } from "@/config/admin";
import { GUIDES_CATEGORY, ITINERARIES_CATEGORY } from "@/content/blog/categories";
import type { DestinationPostPage } from "@/content/blog/schema";
import { EditorSectionCard } from "@/features/admin-shell/components/content-editor";
import { Text } from "@/features/admin-shell/components/form-kit";
import type { BlogRowOption } from "@/features/blog/blog-admin.types";
import { postRowStandard } from "../../post-rows";
import { ArrangeList } from "./arrange-list";

const PAGE_NAMES: Record<DestinationPostPage, string> = { overview: "Main page", tours: "Tours", experiences: "Things to do", attractions: "Attractions" };

export function PostRowCards({
  page,
  idPrefix,
  name,
  slug,
  posts,
  legacyItinerariesTitle,
}: {
  page: DestinationPostPage;
  /** Section ids: "<prefix>-post-itineraries", "<prefix>-post-guides". */
  idPrefix: string;
  name: string;
  /** The destination's address ("" while new). */
  slug: string;
  posts: readonly BlogRowOption[];
  /** The Attractions page's itineraries title typed before these sections existed. */
  legacyItinerariesTitle?: string;
}) {
  const standard = postRowStandard(name || "…", page);
  const where = PAGE_NAMES[page];
  const row = (category: string) =>
    posts
      .filter((p) => p.category === category && Boolean(slug) && p.destinations.includes(slug) && p.showOn.includes(page))
      .map((p) => ({
        key: p.slug,
        title: p.title,
        note: p.draft ? "draft, not shown until published" : undefined,
        href: `${ADMIN_PATHS.blog}${p.id}/`,
        createdAt: p.publishedOn,
      }));
  // Words only: the list puts them in its own paragraph.
  const empty = (category: string) => (
    <>
      No {category} post shows here yet. In{" "}
      <a href={ADMIN_PATHS.blog} className="font-medium text-river underline underline-offset-4">
        Admin → Blog
      </a>
      , open a post and, under Settings → Where this post shows, choose the {category} category, tick {name || "this destination"} and “{where}”.
    </>
  );
  const note = (category: string) =>
    `The ${category} blog posts that tick this destination and “${where}” in their own editor (Admin → Blog → Settings → Where this post shows). Here you only arrange the order; to add or remove one, change that post. New ones show first until arranged. With none, the row is hidden.`;

  return (
    <>
      <EditorSectionCard id={`${idPrefix}-post-itineraries`} title="Itineraries" text={`${note("Travel Itineraries")} Each card shows the post's photo, title, summary, its days, and a “Read full blog” button.`}>
        <Text
          path={["postRows", page, "itinerariesTitle"]}
          label="Section title"
          optional
          wide
          maxLength={120}
          placeholder={legacyItinerariesTitle || standard.itineraries}
          hint="Leave empty to show the title shown greyed."
        />
        <ArrangeList path={["postRows", page, "itineraries"]} label="Itineraries" items={row(ITINERARIES_CATEGORY)} empty={empty("Travel Itineraries")} />
      </EditorSectionCard>

      <EditorSectionCard id={`${idPrefix}-post-guides`} title="Travel guides (blog)" text={`${note("Travel Guides")} Each card shows the post's photo, date, title and summary, and opens the post.`}>
        <Text path={["postRows", page, "guidesTitle"]} label="Section title" optional wide maxLength={120} placeholder={standard.guides} hint="Leave empty to show the title shown greyed." />
        <ArrangeList path={["postRows", page, "guides"]} label="Travel guides" items={row(GUIDES_CATEGORY)} empty={empty("Travel Guides")} />
      </EditorSectionCard>
    </>
  );
}
