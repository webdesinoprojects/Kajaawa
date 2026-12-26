"use client";

/**
 * Admin → Themes (admins only): four separate lists, one box each. Tour themes (Family,
 * Honeymoon…), experience themes (Trekking, Camping…) and attraction themes (Waterfalls,
 * Viewpoints…) since 15 Dec 2026, and trip types (Outstation, Airport transfers…) for cabs since 17 Dec
 * 2026, each shared by every destination. Renaming a theme changes it
 * everywhere it is ticked; deleting one takes it off (a deleted id still stored on a tour,
 * experience or attraction is ignored when read, as with labels).
 */
import type { ReactNode } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { themeListsSchema, type ThemeKind, type ThemeLists } from "@/content/themes/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { List, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "../settings-admin.types";

const SECTIONS: readonly EditorSection[] = [
  { id: "tour-themes", title: "Tour themes", roots: ["tours"] },
  { id: "experience-themes", title: "Experience themes", roots: ["experiences"] },
  { id: "attraction-themes", title: "Attraction themes", roots: ["attractions"] },
  { id: "trip-types", title: "Trip types", roots: ["cabs"] },
];
const NAMES: Record<string, string> = {
  tours: "Tour theme",
  experiences: "Experience theme",
  attractions: "Attraction theme",
  cabs: "Trip type",
  name: "Name",
  wording: "Page title wording",
  id: "Id",
};

const check = (data: ThemeLists) => {
  const parsed = themeListsSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

type Box = { kind: ThemeKind; id: string; title: string; text: ReactNode; example: string; label: string };

const BOXES: readonly Box[] = [
  {
    kind: "tours",
    id: "tour-themes",
    title: "Tour themes",
    label: "Tour themes",
    example: "e.g. “Family”",
    text: (
      <p>
        Who a tour is for: Family, Honeymoon, Adventure… Each tour ticks its themes in its own editor. On every destination, the filter chips above its Tours page are the themes
        its tours use, and each of them gets its own page, such as /destinations/meghalaya/family-tours/.
      </p>
    ),
  },
  {
    kind: "experiences",
    id: "experience-themes",
    title: "Experience themes",
    label: "Experience themes",
    example: "e.g. “Camping”",
    text: (
      <p>
        What you do: Trekking, Camping, After dark… Each experience ticks its themes in its own editor, and so does a tour that also shows on the Things to do page. On every
        destination, the filter chips above its Things to do page are the themes its experiences and those tours use.
      </p>
    ),
  },
  {
    kind: "attractions",
    id: "attraction-themes",
    title: "Attraction themes",
    label: "Attraction themes",
    example: "e.g. “Waterfalls”",
    text: (
      <p>
        What kind of place it is: Waterfalls, Viewpoints, Sacred forests… Each attraction ticks its themes in its own editor (Admin → Attractions). The filter chips on a
        destination&apos;s Places to Visit page are the themes its attractions use.
      </p>
    ),
  },
  {
    kind: "cabs",
    id: "trip-types",
    title: "Trip types",
    label: "Trip types",
    example: "e.g. “Honeymoon cabs”",
    text: (
      <p>
        What kind of trip a cab is for: Outstation, Airport transfers, Hourly rentals… Each cab page ticks its trip types in its own editor (Admin → Cab pages → Top of the page); the first one ticked also decides which tab the search form on that page opens on.
        On every destination, the filter chips above its Cabs page are the trip types its cabs use, in this order. A type with no cab on a destination doesn&apos;t show there. (The cars
        themselves, Hatchback, Sedan, SUV…, are under Admin → Cab fares → Cab types.)
      </p>
    ),
  },
];

export function ThemesEditor({ initial }: { initial: AdminSetting<ThemeLists> }) {
  return (
    <ContentEditor<ThemeLists>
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
        <>
          {BOXES.map((box) => (
            <EditorSectionCard key={box.kind} id={box.id} title={box.title} text={box.text}>
              <List
                path={[box.kind]}
                label={box.label}
                make={() => ({ name: "" }) as unknown as ThemeLists[typeof box.kind][number]}
                addLabel={box.kind === "cabs" ? "Add type" : "Add theme"}
                title={(t: { name: string }) => t.name || (box.kind === "cabs" ? "New type" : "New theme")}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" wide maxLength={40} hint={`${box.example}. Shown on the filter chips and in the editors.`} />
                    {box.kind === "tours" ? (
                      <Text
                        path={[...p, "wording"]}
                        label="Page title wording"
                        optional
                        wide
                        maxLength={40}
                        placeholder="Leave empty to use the name"
                        hint="Only if the name reads oddly in a sentence. Each destination has a page for this theme's tours, titled “Meghalaya … tour packages”: e.g. “river and lake” for “On the water” gives “Meghalaya river and lake tour packages”. Empty: the name, in small letters."
                      />
                    ) : null}
                  </>
                )}
              </List>
            </EditorSectionCard>
          ))}
        </>
      )}
    </ContentEditor>
  );
}
