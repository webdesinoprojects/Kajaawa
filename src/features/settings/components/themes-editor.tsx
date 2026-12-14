"use client";

/**
 * Admin → Themes (admins only): the shared list of themes ("Waterfalls", "Family",
 * "Walks & treks"…) that tours and experiences tick, for the filter chips on destination
 * pages. Renaming a theme changes it everywhere; deleting one takes it off every tour and
 * experience (a deleted id still stored on one is ignored when read, as with labels).
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { themesSchema, type Theme, type ThemesSettings } from "@/content/themes/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { List, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "../settings-admin.types";

const SECTIONS: readonly EditorSection[] = [{ id: "themes", title: "Themes", roots: ["themes"] }];
const NAMES: Record<string, string> = { themes: "Theme", name: "Name", id: "Id" };

const check = (data: ThemesSettings) => {
  const parsed = themesSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function ThemesEditor({ initial }: { initial: AdminSetting<ThemesSettings> }) {
  return (
    <ContentEditor<ThemesSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/themes/`}
      adminPath={ADMIN_PATHS.themes}
      publicPath={() => "/destinations/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <EditorSectionCard
          id="themes"
          title="Themes"
          text={
            <p>
              What tours and experiences are about: Waterfalls, Family, Walks &amp; treks… Soon each tour and experience ticks its themes in its own editor, and on every destination it
              shows in, the filter chips are the themes its tours and experiences use. For now this list is being set up: destination pages still use their own filters. Renaming a theme
              changes it everywhere. Deleting one takes it off every tour and experience, and its filter chip goes from every destination. Attractions keep their own themes, in each
              destination.
            </p>
          }
        >
          <List path={["themes"]} label="Themes" make={() => ({ name: "" }) as unknown as Theme} addLabel="Add theme" title={(t: Theme) => t.name || "New theme"}>
            {(p) => <Text path={[...p, "name"]} label="Name" wide maxLength={40} hint="e.g. “Waterfalls”. Shown on the filter chips and in the editors." />}
          </List>
        </EditorSectionCard>
      )}
    </ContentEditor>
  );
}
