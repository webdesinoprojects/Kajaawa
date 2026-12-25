"use client";

/** Add or change one sightseeing taxi package: draft / published, with a price per cab. */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { ReviewsNote, type ReviewsNoteInfo } from "@/features/reviews/components/reviews-note";
import { CodedAddress, Choices, Lines, List, LongText, NumberField, PhotoField, SearchChoices, Select, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { issueFields, packageSlugSchema, taxiPackageSchema } from "../../cab-fares-admin.schema";
import type { AdminTaxiPackage } from "../../cab-fares-admin.types";
import { packagePath } from "../../search";
import { CabGrid, type CabOption } from "./cab-grid";
import { ArrangeList } from "@/features/destinations/components/editor/arrange-list";

type Data = Record<string, unknown>;

/**
 * Sections in the order of the package's page (/taxi-packages/<slug>/), top to bottom,
 * then what isn't on the page itself: where the package is listed, its address, and its
 * search-engine text (title, description, share photo).
 */
const SECTIONS: readonly EditorSection[] = [
  { id: "top", title: "Top of the page", roots: ["title", "days", "start", "end"] },
  { id: "photos", title: "Photos", roots: ["gallery", "cover"] },
  { id: "prices", title: "Booking box and prices", roots: ["prices", "onlineBooking"] },
  { id: "about", title: "About this package", roots: ["about", "places"] },
  { id: "days", title: "Itinerary", roots: ["itinerary"] },
  { id: "included", title: "Included / Not included", roots: ["inclusions", "exclusions"] },
  { id: "note", title: "Please note", roots: ["notes"] },
  { id: "reviews", title: "Reviews", roots: [] },
  { id: "lists", title: "Where it's listed", roots: ["destinations", "locations", "destination", "sortOrder"] },
  { id: "address", title: "Page address", roots: ["slug"] },
  { id: "seo", title: "Search engines", roots: ["seo", "excerpt"] },
];

const NAMES: Record<string, string> = {
  excerpt: "Description", seo: "Search engines", image: "Share photo", days: "Days", nights: "Nights", start: "Pickup", end: "Drop", locations: "Location", destinations: "Destination", destination: "Breadcrumb destination", prices: "Price",
  cover: "Cover photo", gallery: "Photo", about: "About", places: "Places", itinerary: "Day", inclusions: "Included", exclusions: "Not included", notes: "Please note", heading: "Subheading", text: "Note", onlineBooking: "Book online", sortOrder: "Position",
};

/** Which part of the page each section edits, for the live preview beside the form. */
const PREVIEW_TARGETS: Record<string, string> = {
  top: "top",
  photos: "top",
  prices: '[aria-labelledby="cab-title"]',
  about: '[aria-labelledby="about-title"]',
  days: '[aria-labelledby="itin-title"]',
  included: "#included",
  note: '[aria-labelledby="note-title"]',
  reviews: "#reviews",
};

const blank = (): Data => ({
  slug: "", title: "", excerpt: "", seo: {}, about: [], days: 1, nights: 0, start: "", end: "", places: [], locations: [], destinations: [], cover: "", gallery: [],
  itinerary: [], inclusions: [], exclusions: [], notes: [], onlineBooking: true, prices: [], cabOrder: [],
});

export function PackageEditor({
  initial,
  canEdit,
  cabs,
  locations,
  destinations,
  reviews,
}: {
  initial: AdminTaxiPackage | null;
  canEdit: boolean;
  cabs: CabOption[];
  locations: { value: string; label: string }[];
  /** Every destination (drafts marked), for the breadcrumb's destination. */
  destinations: { value: string; label: string }[];
  /** How many reviews this package has (Admin → Reviews). */
  reviews: ReviewsNoteInfo;
}) {
  const check = (data: Data) => {
    const body = taxiPackageSchema.safeParse(data);
    const address = initial ? null : packageSlugSchema.safeParse(data);
    const errors = { ...(body.success ? {} : issueFields(body.error)), ...(address && !address.success ? issueFields(address.error) : {}) };
    return Object.keys(errors).length ? errors : null;
  };

  const livePreview: LivePreviewConfig<Data> = {
    kind: "taxi-package",
    targets: PREVIEW_TARGETS,
    // What a new package can't have yet: its address, and a location (its "More … packages").
    prepare: (data) => ({
      ...data,
      slug: initial?.slug || data.slug || "new-package",
      locations: (data.locations as string[] | undefined)?.length ? data.locations : [locations[0]?.value ?? "none-yet"],
    }),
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
      livePreview={livePreview}
    >
      {({ data, isNew }) => (
        <>
          <EditorSectionCard id="top" title="Top of the page" text="The big title and the Pickup / Drop chips under it.">
            <Text path={["title"]} label="Title" wide hint="Also on the package's cards and in the breadcrumb." />
            <Text path={["start"]} label="Pickup city" hint="The “Pickup” chip. Must have the name of a city in Cab inventory in it: that city's cabs are the ones booked." />
            <Text path={["end"]} label="Drop city" hint="The “Drop” chip under the title." />
            <NumberField path={["days"]} label="Days" hint="The badge in the booking box and on the cards, e.g. “3 Days”." />
          </EditorSectionCard>

          <EditorSectionCard id="photos" title="Photos" text="The photos under the title, in order.">
            <List<string> path={["gallery"]} label="Photos" hint="Empty shows the cover photo." addLabel="Add photo" make={() => ""} title={(src) => src.split("/").pop() || "New photo"}>
              {(p) => <PhotoField path={p} />}
            </List>
            <PhotoField path={["cover"]} label="Cover photo" hint="The photo on the package's cards and in link previews (WhatsApp, Facebook…). On this page only when there are no photos above." />
          </EditorSectionCard>

          <EditorSectionCard id="prices" title="Booking box and prices" text="The box beside the text: a price per cab, the duration badge from the top of the page, and the button.">
            <CabGrid path={["prices"]} cabs={cabs} label="Price per cab, for the whole trip" hint="Leave a row empty if that cab isn't offered. The cheapest is the “Starting from” price on the cards. With no price at all, the website shows “Price on request”." columns={[{ name: "price", label: "Price", money: true }]} />
            {/* The order of "Choose your cab": only the cabs with a price (18 Dec 2026). */}
            <ArrangeList
              path={["cabOrder"]}
              label="Order of “Choose your cab”"
              fresh="last"
              unplacedNote="not arranged yet: shown after the others on the website, cheapest first"
              items={cabs.flatMap((cab) => {
                const price = ((data.prices ?? []) as { vehicle: string; price: number }[]).find((p) => p.vehicle === cab.key)?.price;
                // `createdAt` only sorts the ones not arranged yet: cheapest first.
                return price ? [{ key: cab.key, title: cab.name, note: `₹${price.toLocaleString("en-IN")}${cab.active ? "" : " · hidden cab type, not shown"}`, createdAt: String(price).padStart(9, "0") }] : [];
              })}
              empty="Give at least one cab a price above to arrange them."
            />
            <Toggle path={["onlineBooking"]} label="Book online" hint="On: customers pay online with “Book now”. Off: the page only takes queries (“Send query”), for custom packages you quote by hand. A cab with 0 free in Cab inventory on the customer's date can't be booked; they are offered “Send query”." />
          </EditorSectionCard>

          <EditorSectionCard id="about" title="About this package">
            <Lines path={["about"]} label="About this package" paragraphs rows={7} />
            <Lines path={["places"]} label="Places covered" rows={6} hint="One per line. Shown as “Places covered: A › B › C” under the text, and on the cards." />
          </EditorSectionCard>

          <EditorSectionCard id="days" title="Itinerary" text="One fold-out per day (D1, D2…).">
            <List<{ title: string; text: string }> path={["itinerary"]} label="Days" addLabel="Add day" make={() => ({ title: "", text: "" })} title={(d, i) => d.title || `Day ${i + 1}`}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Title" wide />
                  <LongText path={[...p, "text"]} label="What happens" rows={3} />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="included" title="Included / Not included" text="The two lists side by side.">
            <Lines path={["inclusions"]} label="Included" rows={6} />
            <Lines path={["exclusions"]} label="Not included" rows={6} />
          </EditorSectionCard>

          <EditorSectionCard id="note" title="Please note" text="Optional notes under Included / Not included. Each has a bold subheading and a short note.">
            <List<{ heading: string; text: string }> path={["notes"]} label="Notes" addLabel="Add note" make={() => ({ heading: "", text: "" })} title={(n) => n.heading || "New note"}>
              {(p) => (
                <>
                  <Text path={[...p, "heading"]} label="Subheading" wide hint="e.g. “Cabs”, “Timings”, “Entry tickets”." />
                  <LongText path={[...p, "text"]} label="Note" rows={3} />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="reviews" title="Reviews" text="Customer reviews, after Please note. Each is written once in Admin → Reviews and shows here and on the Cabs page of the destinations this package ticks. With none, this section isn't on the page.">
            <ReviewsNote subject="taxi" slug={initial?.slug ?? ""} info={reviews} />
          </EditorSectionCard>

          <EditorSectionCard
            id="lists"
            title="Where it's listed"
            text="Not on this page: where its card shows. The “More … packages” row at the bottom of this page shows the other packages of the same locations."
          >
            <SearchChoices path={["destinations"]} label="Destinations (Cabs page)" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The destinations whose Cabs page lists this package in its “Sightseeing taxi packages” (with its prices). Type the first letters to find one; draft destinations are marked. With none ticked it shows on no destination's Cabs page." />
            <Choices path={["locations"]} label="Show under these locations" options={locations} hint="On /taxi-packages/, in the booking box's Sightseeing search and in “More … packages”. Add new locations in Cab fares → Settings." />
            <Select
              path={["destination"]}
              label="Destination"
              optional
              options={destinations}
              hint="The destination in this page's breadcrumb: Home › Destinations › Delhi › Cabs › this package. None shows Home › Taxi packages › this package. A draft destination counts as none until it is published."
            />
            <NumberField path={["sortOrder"]} label="Position in lists" optional hint="Smaller comes first. Empty keeps the current place." />
          </EditorSectionCard>

          <EditorSectionCard id="address" title="Page address" text="Not shown on the page.">
            {isNew ? (
              <CodedAddress path={["slug"]} titlePath={["title"]} folder="/cars/" kind="taxiPackage" />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{packagePath(initial?.slug ?? "")}</span> (fixed)
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews (WhatsApp, Facebook…) show for this page. Not shown on the page itself.">
            <Text path={["seo", "title"]} label="Page title" optional wide maxLength={70} placeholder={`${String(data.title || "…")} Taxi Package`} hint="About 60 characters show in Google. Leave empty to use the title shown greyed." />
            <LongText path={["excerpt"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            <PhotoField path={["seo", "image"]} label="Share photo" nullable hint="Shown when the link is shared. Empty uses the cover photo." />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
