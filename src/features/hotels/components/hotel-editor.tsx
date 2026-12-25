"use client";

/**
 * The hotel edit form (Admin → Hotels, 16 Dec 2026): name, place, type and stars; its photos;
 * its description and facilities. What a visitor sees in the hotel's pop-up on a tour page,
 * top to bottom. A hotel has no page of its own, so there's no "View on site".
 *
 * The shared frame (action bar, save / publish, section menu, error list, leave warning) is
 * ContentEditor. People with view access only see it read-only.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { HOTEL_FACILITIES, HOTEL_TYPES, hotelSchema, type Hotel } from "@/content/hotels/schema";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Choices, ImageFields, List, LongText, NumberField, Optional, Select, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "../hotels-admin.schema";
import type { AdminHotel } from "../hotels-admin.types";

const SECTIONS: readonly EditorSection[] = [
  { id: "top", title: "Name & place", roots: ["name", "place", "type", "stars"] },
  { id: "photos", title: "Photos", roots: ["image", "images"] },
  { id: "about", title: "Description & facilities", roots: ["description", "facilities"] },
];

const NAMES: Record<string, string> = {
  name: "Name", place: "Place", type: "Type", stars: "Stars", image: "Cover photo", images: "Photo", src: "Photo address", alt: "Description",
  description: "Description", facilities: "Facilities", slug: "Address",
};

/** Its card and pop-up as a tour's Stays show them, beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<Hotel> = {
  kind: "hotel",
  targets: {},
  prepare: (hotel) => (hotel.slug ? hotel : { ...hotel, slug: "new-hotel" }),
};

const blankHotel = (): Hotel => ({ slug: "", name: "", place: "", type: "hotel", images: [], description: "", facilities: [] });

const check = (data: Hotel) => {
  // The slug is made from the name on the server; a stand-in keeps the check from tripping on it.
  const parsed = hotelSchema.safeParse({ ...data, slug: data.slug || "new" });
  return parsed.success ? null : issueFields(parsed.error);
};

export function HotelEditor({
  initial,
  canEdit,
}: {
  /** null = adding a new hotel. */
  initial: AdminHotel | null;
  canEdit: boolean;
}) {
  return (
    <ContentEditor<Hotel>
      bodyKey="hotel"
      api={`${ADMIN_API}/hotels/`}
      adminPath={ADMIN_PATHS.hotels}
      publicPath={null}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.hotel }}
      blank={blankHotel}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
      livePreview={LIVE_PREVIEW}
    >
      {() => (
        <>
          <EditorSectionCard
            id="top"
            title="Name & place"
            text="Shown on the hotel's card in a tour's Stays and at the top of its pop-up. Renaming a hotel changes it on every tour that stays there."
          >
            <Text path={["name"]} label="Name" wide maxLength={120} hint="e.g. “Hotel Blue Pine”. Without “or similar”: a tour adds that itself." />
            <Text path={["place"]} label="Place" maxLength={80} hint="The town it is in, e.g. “Shillong”. A tour's stop offers that place's hotels first." />
            <Select path={["type"]} label="Type" options={HOTEL_TYPES.map((t) => ({ value: t.id, label: t.label }))} hint="A small tag on its card, so a camp doesn't look like a hotel." />
            <NumberField path={["stars"]} label="Stars" optional hint="1 to 5. Leave empty for most homestays and camps." />
          </EditorSectionCard>

          <EditorSectionCard
            id="photos"
            title="Photos"
            text="The cover photo is on the hotel's card; all of them open in the pop-up's gallery. Without a cover photo, tour pages show this hotel as its name only, as before."
          >
            <Optional path={["image"]} label="Has a cover photo" make={() => ({ src: "", alt: "" })}>
              <ImageFields path={["image"]} label="Cover photo" />
            </Optional>
            <List path={["images"]} label="More photos" make={() => ({ src: "", alt: "" })} addLabel="Add photo" title={(p: { alt: string; src: string }) => p.alt || p.src.split("/").pop() || "New photo"}>
              {(p) => <ImageFields path={p} label="Photo" />}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="about" title="Description & facilities" text="Shown in the pop-up under the photos.">
            <LongText path={["description"]} label="Description" optional rows={3} maxLength={600} hint="Two or three lines: what it's like and where it is." />
            <Choices path={["facilities"]} label="Facilities" options={HOTEL_FACILITIES.map((f) => ({ value: f.id, label: f.label }))} />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
