"use client";

/** The /attractions/ or /things-to-do/ page's titles, destination cards and search text (client request, 31 Dec 2026), as the /tours/ page's. */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ATTRACTIONS_PATH, THINGS_PATH } from "@/content/destinations/slugs";
import { destinationIndexSchema, type DestinationIndexSettings } from "@/content/settings/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { LongText, SharePhotoField, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { ArrangeList } from "@/features/destinations/components/editor/arrange-list";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { makeGaps } from "@/features/sections/components/added-sections-editor";
import { DESTINATION_LIST_SLOTS } from "../list-page-slots";
import type { AdminSetting } from "../settings-admin.types";
import type { TourDestinationChoice } from "./tours-page-editor";

/** What differs between the two pages. */
const PAGES = {
  attractions: {
    kind: "attractions-page",
    path: ATTRACTIONS_PATH,
    adminPath: ADMIN_PATHS.attractionsPage,
    all: "All attractions",
    cards: "Each card shows the destination's first big photo, its name and how many places it has, and opens its Places to visit page. A destination shows only while it is published and has at least one published attraction.",
    list: "Every published attraction",
  },
  things: {
    kind: "things-page",
    path: THINGS_PATH,
    adminPath: ADMIN_PATHS.thingsPage,
    all: "All things to do",
    cards: "Each card shows the destination's first big photo, its name and how many things to do it has, and opens its Things to do page. A destination shows only while it is published and has at least one of them.",
    list: "Every published tour and experience that ticks “Things to do page” and a published destination",
  },
} as const;

const sectionsOf = (all: string): readonly EditorSection[] => [
  { id: "destinations", title: "Destination cards", roots: ["destinations.title", "destinations.text", "destinations.order"] },
  { id: "all", title: all, roots: ["destinations.allTitle"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
];

/** Where staff can add their own sections. */
const GAPS = makeGaps([{ path: ["added"], slots: DESTINATION_LIST_SLOTS }]);

const previewOf = (kind: "attractions-page" | "things-page"): LivePreviewConfig<DestinationIndexSettings> => ({ kind, targets: { destinations: "top", all: "#all-items", "taxi-links": "end" } });
/** Made once: the editor compares them between draws. */
const SETUP = {
  attractions: { sections: sectionsOf(PAGES.attractions.all), preview: previewOf("attractions-page") },
  things: { sections: sectionsOf(PAGES.things.all), preview: previewOf("things-page") },
};

const check = (data: DestinationIndexSettings) => {
  const parsed = destinationIndexSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function DestinationListPageEditor({
  page,
  initial,
  canEdit,
  destinations,
  linkPages,
}: {
  page: keyof typeof PAGES;
  initial: AdminSetting<DestinationIndexSettings>;
  canEdit: boolean;
  destinations: TourDestinationChoice[];
  /** Every page an added section can show as a card or open. */
  linkPages: LinkablePage[];
}) {
  const words = PAGES[page];
  return (
    <LinkPagesProvider pages={linkPages}>
      <ContentEditor<DestinationIndexSettings>
        bodyKey="content"
        api={`${ADMIN_API}/settings/${words.kind}/`}
        adminPath={words.adminPath}
        publicPath={() => words.path}
        single
        initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
        blank={() => initial.content}
        check={check}
        canEdit={canEdit}
        sections={SETUP[page].sections}
        livePreview={SETUP[page].preview}
        gaps={GAPS}
        names={{ description: "Description", src: "Photo address", alt: "Description", title: "Title", text: "Line under the title", order: "Order", allTitle: "Title" }}
      >
        {() => (
          <>
            <EditorSectionCard
              id="destinations"
              title="Destination cards"
              text={`The row of big destination cards at the top. ${words.cards}`}
            >
              <Text path={["destinations", "title"]} label="Title" wide maxLength={80} hint="Also the page's main heading." />
              <Text path={["destinations", "text"]} label="Line under the title" optional wide maxLength={200} hint="Leave empty for no line." />
              <ArrangeList
                path={["destinations", "order"]}
                label="Order of the cards"
                items={destinations.map((d) => ({
                  key: d.slug,
                  title: d.name,
                  note: d.draft ? "draft, not shown until published" : undefined,
                  href: `${ADMIN_PATHS.destinations}${d.id}/`,
                  createdAt: d.createdAt,
                }))}
                empty="No destination yet. Add one on Admin → Destinations."
              />
            </EditorSectionCard>
            <EditorSectionCard
              id="all"
              title={words.all}
              text={`${words.list}, each once, also when it is in several destinations. Destinations take turns, in the order of the cards above, so the first rows aren't all from one place. Within a destination they follow the order arranged on it.`}
            >
              <Text path={["destinations", "allTitle"]} label="Title" wide maxLength={80} />
            </EditorSectionCard>
            <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
              <SharePhotoField path={["seo", "image"]} fallback="it uses the site's default share photo (Admin → Site settings)" />
            </EditorSectionCard>
            <EditorSectionCard id="taxi-links" title="Our Taxi Service" text="The row of taxi links just above the footer. Its title and links are the same on every page: Admin → Site settings → Our Taxi Service.">
              <Toggle path={["taxiLinks"]} label="Show “Our Taxi Service” at the bottom of this page" fallback />
            </EditorSectionCard>
          </>
        )}
      </ContentEditor>
    </LinkPagesProvider>
  );
}
