"use client";

/** Add or change one sightseeing taxi package: draft / published, with a price per cab. */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Choices, Lines, List, LongText, NumberField, PhotoField, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { issueFields, packageSlugSchema, taxiPackageSchema } from "../../cab-fares-admin.schema";
import type { AdminTaxiPackage } from "../../cab-fares-admin.types";
import { packagePath } from "../../search";
import { CabGrid, type CabOption } from "./cab-grid";

type Data = Record<string, unknown>;

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["title", "slug", "excerpt", "days", "nights", "start", "end", "locations", "sortOrder"] },
  { id: "prices", title: "Prices", roots: ["prices"] },
  { id: "photos", title: "Photos", roots: ["cover", "gallery"] },
  { id: "about", title: "About and places", roots: ["about", "places"] },
  { id: "days", title: "Day plan", roots: ["itinerary"] },
  { id: "included", title: "What's included", roots: ["inclusions", "exclusions"] },
];

const NAMES: Record<string, string> = {
  excerpt: "Short description", days: "Days", nights: "Nights", start: "Pickup", end: "Drop", locations: "Location", prices: "Price",
  cover: "Cover photo", gallery: "Photo", about: "About", places: "Places", itinerary: "Day", inclusions: "Included", exclusions: "Not included", onlineBooking: "Book online", sortOrder: "Position",
};

const blank = (): Data => ({
  slug: "", title: "", excerpt: "", about: [], days: 1, nights: 0, start: "", end: "", places: [], locations: [], cover: "", gallery: [],
  itinerary: [], inclusions: [], exclusions: [], onlineBooking: true, prices: [],
});

export function PackageEditor({ initial, canEdit, cabs, locations }: { initial: AdminTaxiPackage | null; canEdit: boolean; cabs: CabOption[]; locations: { value: string; label: string }[] }) {
  const check = (data: Data) => {
    const body = taxiPackageSchema.safeParse(data);
    const address = initial ? null : packageSlugSchema.safeParse(data);
    const errors = { ...(body.success ? {} : issueFields(body.error)), ...(address && !address.success ? issueFields(address.error) : {}) };
    return Object.keys(errors).length ? errors : null;
  };

  return (
    <ContentEditor<Data>
      bodyKey="package"
      api={`${ADMIN_API}/taxi-packages/`}
      adminPath={ADMIN_PATHS.taxiPackages}
      publicPath={packagePath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.package as unknown as Data }}
      blank={blank}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {({ isNew }) => (
        <>
          <EditorSectionCard id="basics" title="Basics">
            <Text path={["title"]} label="Title" wide />
            {isNew ? <Text path={["slug"]} label="Address" wide placeholder="shillong-one-day-sightseeing" hint="The page becomes /taxi-packages/<this>/. It can't be changed later." /> : null}
            <LongText path={["excerpt"]} label="Short description" rows={2} hint="For link previews." />
            <NumberField path={["days"]} label="Days" />
            <NumberField path={["nights"]} label="Nights" />
            <Text path={["start"]} label="Pickup city" hint="Must be in a service area." />
            <Text path={["end"]} label="Drop city" />
            <Choices path={["locations"]} label="Show under these locations" options={locations} hint="Add new locations in Cab fares → Settings." />
            <Toggle path={["onlineBooking"]} label="Book online" hint="On: customers pay online with “Book now”. Off: the page only takes queries (“Send query”), for custom packages you quote by hand." />
            <NumberField path={["sortOrder"]} label="Position in lists" optional hint="Smaller comes first. Empty keeps the current place." />
          </EditorSectionCard>

          <EditorSectionCard id="prices" title="Prices">
            <CabGrid path={["prices"]} cabs={cabs} label="Price per cab, for the whole trip" hint="Leave a row empty if that cab isn't offered. Publishing needs at least one price." columns={[{ name: "price", label: "Price", money: true }]} />
          </EditorSectionCard>

          <EditorSectionCard id="photos" title="Photos">
            <PhotoField path={["cover"]} label="Cover photo" />
            <List<string> path={["gallery"]} label="Gallery" hint="Empty shows the cover photo." addLabel="Add photo" make={() => ""} title={(src) => src.split("/").pop() || "New photo"}>
              {(p) => <PhotoField path={p} />}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="about" title="About and places">
            <Lines path={["about"]} label="About this package" paragraphs rows={7} />
            <Lines path={["places"]} label="Places covered" rows={6} />
          </EditorSectionCard>

          <EditorSectionCard id="days" title="Day plan">
            <List<{ title: string; text: string }> path={["itinerary"]} label="Days" addLabel="Add day" make={() => ({ title: "", text: "" })} title={(d, i) => d.title || `Day ${i + 1}`}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Title" wide />
                  <LongText path={[...p, "text"]} label="What happens" rows={3} />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="included" title="What's included">
            <Lines path={["inclusions"]} label="Included" rows={6} />
            <Lines path={["exclusions"]} label="Not included" rows={6} />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
