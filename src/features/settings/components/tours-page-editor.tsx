"use client";

/** The /tours/ page's heading and search text (decision 10.42). */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { toursIndexSchema, type ToursIndexSettings } from "@/content/settings/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { LongText, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "../settings-admin.types";

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["heading"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
];

const check = (data: ToursIndexSettings) => {
  const parsed = toursIndexSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function ToursPageEditor({ initial, canEdit }: { initial: AdminSetting<ToursIndexSettings>; canEdit: boolean }) {
  return (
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
      names={{ heading: "Heading", description: "Description" }}
    >
      {() => (
        <>
          <EditorSectionCard id="basics" title="Basics" text="The tours themselves and their order are edited under Tours.">
            <Text path={["heading"]} label="Heading" wide />
          </EditorSectionCard>
          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
