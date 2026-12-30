"use client";

/** The /tours/ page's heading, its destination cards row (16 Dec 2026) and search text (decision 10.42). */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ArrangeList } from "@/features/destinations/components/editor/arrange-list";
import { toursIndexSchema, type ToursIndexSettings } from "@/content/settings/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { LongText, SharePhotoField, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "../settings-admin.types";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { makeGaps } from "@/features/sections/components/added-sections-editor";
import { TOURS_LIST_SLOTS } from "../list-page-slots";

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["heading"] },
  { id: "destinations", title: "Destination cards", roots: ["destinations.title", "destinations.text", "destinations.order"] },
  { id: "all", title: "All tours", roots: ["destinations.allTitle"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
];

/** Where staff can add their own sections (30 Dec 2026). */
const GAPS = makeGaps([{ path: ["added"], slots: TOURS_LIST_SLOTS }]);

const LIVE_PREVIEW: LivePreviewConfig<ToursIndexSettings> = {
  kind: "tours-page",
  targets: { basics: "top", destinations: "top", all: "#all-tours", "taxi-links": "end" },
};

const check = (data: ToursIndexSettings) => {
  const parsed = toursIndexSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** A destination the cards row can show, for arranging. */
export type TourDestinationChoice = { id: string; slug: string; name: string; draft: boolean; createdAt: string };

export function ToursPageEditor({
  initial,
  canEdit,
  destinations,
  linkPages,
}: {
  initial: AdminSetting<ToursIndexSettings>;
  canEdit: boolean;
  destinations: TourDestinationChoice[];
  /** Every page an added section can show as a card or open. */
  linkPages: LinkablePage[];
}) {
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<ToursIndexSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/tours-page/`}
      adminPath={ADMIN_PATHS.toursPage}
      publicPath={() => "/tours/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      livePreview={LIVE_PREVIEW}
      gaps={GAPS}
      names={{ heading: "Heading", description: "Description", src: "Photo address", alt: "Description", title: "Title", text: "Line under the title", order: "Order", allTitle: "Title" }}
    >
      {() => (
        <>
          <EditorSectionCard id="basics" title="Basics" text="The tours themselves and their order are edited under Tours.">
            <Text path={["heading"]} label="Heading" wide hint="Shown at the top only when no destination card shows; otherwise the destination cards' title is the page's heading. Also the page's name in Google's breadcrumb." />
          </EditorSectionCard>
          <EditorSectionCard
            id="destinations"
            title="Destination cards"
            text="The row of big destination cards under the heading. Each card shows the destination's first big photo, its name, how many tours are on its Tours page and the lowest price there, and opens that Tours page. A destination shows only while it is published and has at least one tour; the row is hidden when none has."
          >
            <Text path={["destinations", "title"]} label="Title" wide maxLength={80} />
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
          <EditorSectionCard id="all" title="All tours" text="The grid of every tour under the destination cards (shown only when there are destination cards). The tours themselves and their order are edited under Tours.">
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
