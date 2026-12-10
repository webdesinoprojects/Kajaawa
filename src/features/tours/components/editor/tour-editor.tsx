"use client";

/**
 * The tour edit form: every part of a tour page and its card, in sections. The shared
 * frame (action bar, save / publish, section menu, error list, leave warning) is
 * ContentEditor; this file only lays out the fields.
 *
 * The page's own sections (includes, highlights, itinerary, hotels, free text) are a
 * list that can be reordered, each with its own fields; free text and policies use the
 * shared block editor. Suggested tours are picked from the tours that exist.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { tourSchema, type MainSection, type Tour } from "@/content/tours/schema";
import { tourPath } from "@/content/tours/slugs";
import { BlockList, InlineText, shorten, type BlockKind } from "@/features/admin-shell/components/block-editor";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Row, Select, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { INCLUDE_ICONS } from "../include-icons";
import { IncludeIconPicker } from "./include-icon-picker";
import { issueFields } from "../../tours-admin.schema";
import type { AdminTour, TourOption } from "../../tours-admin.types";
import { formatAmount } from "@/content/tours/schema";
import { blankTour, newDay, newFaq, newHotelTier, newImage, newPolicy, newPriceTier, newReview, newSection, newStay } from "./blanks";
import { TourBlocks } from "./tour-blocks";

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["title", "slug", "duration"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "photos", title: "Photos", roots: ["gallery"] },
  { id: "card", title: "Card", roots: ["card"] },
  { id: "prices", title: "Prices", roots: ["price"] },
  { id: "page", title: "Page sections", roots: ["main"] },
  { id: "inclusions", title: "Included / excluded", roots: ["inclusions"] },
  { id: "policies", title: "Policies", roots: ["policies"] },
  { id: "faq", title: "FAQs", roots: ["faq"] },
  { id: "reviews", title: "Reviews", roots: ["reviews"] },
  { id: "related", title: "Suggested tours", roots: ["related"] },
  { id: "enquiry", title: "Enquiry form", roots: ["enquiry"] },
];

const NAMES: Record<string, string> = {
  duration: "Duration", value: "Value", ogImage: "Share photo", description: "Description", gallery: "Photo", card: "Card",
  includes: "Includes", price: "Prices", tiers: "Price", amount: "Amount", unit: "Per", note: "Note", enquireLabel: "Button text",
  main: "Page section", items: "Item", days: "Day", notes: "Note", stays: "Stay", place: "Place", names: "Hotels",
  blocks: "Block", content: "Text", head: "Header", rows: "Row", caption: "Caption", inclusions: "Included / excluded",
  includedLabel: "Included heading", excludedLabel: "Excluded heading", included: "Included", excluded: "Excluded",
  policies: "Policy", faq: "FAQs", reviews: "Reviews", related: "Suggested tours", slugs: "Tour", enquiry: "Enquiry form",
  formTitle: "Form title", adultsMax: "Most adults", childrenMax: "Most children",
};

const check = (data: Tour) => {
  const parsed = tourSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

const ICON_WORDS = Object.keys(INCLUDE_ICONS).join(", ");

type Of<K extends MainSection["kind"]> = Extract<MainSection, { kind: K }>;
const titled = (title: string, rest: string) => shorten(title ? `${title}: ${rest}` : rest);

/** The kinds of page section, for the section list. */
const SECTION_KINDS: readonly BlockKind[] = [
  {
    type: "generic",
    label: "Text",
    make: newSection.generic,
    summary: (s: Of<"generic">) => titled(s.title, `${s.blocks.length} blocks`),
    fields: (p) => (
      <>
        <Text path={[...p, "title"]} label="Heading" wide hint="Leave empty to carry on from the section above without a heading." />
        <TourBlocks path={[...p, "blocks"]} />
      </>
    ),
  },
  {
    type: "includes",
    label: "Package includes",
    make: newSection.includes,
    summary: (s: Of<"includes">) => titled(s.title, s.items.join(", ")),
    fields: (p) => (
      <>
        <Text path={[...p, "title"]} label="Heading" wide />
        <Lines path={[...p, "items"]} label="What's included" rows={4} hint={`These words get their own icon: ${ICON_WORDS}. Others get a tick.`} />
      </>
    ),
  },
  {
    type: "highlights",
    label: "Highlights",
    make: newSection.highlights,
    summary: (s: Of<"highlights">) => titled(s.title, `${s.items.length} highlights`),
    fields: (p) => (
      <>
        <Text path={[...p, "title"]} label="Heading" wide />
        <Lines path={[...p, "items"]} label="Highlights" rows={6} />
      </>
    ),
  },
  {
    type: "itinerary",
    label: "Itinerary",
    make: newSection.itinerary,
    summary: (s: Of<"itinerary">) => titled(s.title, `${s.days.length} days`),
    fields: (p) => (
      <>
        <Text path={[...p, "title"]} label="Heading" wide />
        <List path={[...p, "days"]} label="Days" make={newDay} addLabel="Add day" title={(d: { title?: string }, i) => d.title || `Day ${i + 1}`}>
          {(dp) => (
            <>
              <Text path={[...dp, "title"]} label="Day title" optional wide placeholder="Day 1: Guwahati to Shillong" />
              <Lines path={[...dp, "items"]} label="What happens" rows={5} />
              <Lines path={[...dp, "notes"]} label="Notes" rows={2} hint="Shown smaller, e.g. “Overnight stay in Shillong”." />
            </>
          )}
        </List>
      </>
    ),
  },
  {
    type: "hotels",
    label: "Hotels",
    make: newSection.hotels,
    summary: (s: Of<"hotels">) => titled(s.title, s.tiers.map((t) => t.name).join(", ")),
    fields: (p) => (
      <>
        <Text path={[...p, "title"]} label="Heading" wide />
        <List path={[...p, "tiers"]} label="Hotel options" make={newHotelTier} addLabel="Add option" title={(t: { name: string }) => t.name || "New option"}>
          {(tp) => (
            <>
              <Text path={[...tp, "name"]} label="Option name" wide placeholder="Standard" />
              <List path={[...tp, "stays"]} label="Stays" make={newStay} addLabel="Add stay" title={(s: { place: string; names: string }) => [s.place, s.names].filter(Boolean).join(": ") || "New stay"}>
                {(sp) => (
                  <Row>
                    <Text path={[...sp, "place"]} label="Place" placeholder="Shillong" />
                    <Text path={[...sp, "names"]} label="Hotels" placeholder="Hotel A / Hotel B or similar" />
                  </Row>
                )}
              </List>
            </>
          )}
        </List>
      </>
    ),
  },
];

export function TourEditor({
  initial,
  canEdit,
  tours,
}: {
  /** null = adding a new tour. */
  initial: AdminTour | null;
  canEdit: boolean;
  /** Every tour (drafts too) that can be suggested. */
  tours: TourOption[];
}) {
  return (
    <ContentEditor<Tour>
      bodyKey="tour"
      api={`${ADMIN_API}/tours/`}
      adminPath={ADMIN_PATHS.tours}
      publicPath={tourPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.tour }}
      blank={blankTour}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {({ data, isNew }) => {
        const pickable = tours.filter((t) => t.value !== data.slug);
        return (
          <>
            <EditorSectionCard id="basics" title="Basics">
              <Text path={["title"]} label="Title" wide hint="The big heading on the page and the title on its cards." />
              {isNew ? (
                <Text path={["slug"]} label="Address" wide hint="The end of the page address: /tours/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">/tours/{data.slug}/</span> (fixed)
                </p>
              )}
              <Optional path={["duration"]} label="Show a duration" make={() => ({ label: "Duration", value: "" })} nullable>
                <Text path={["duration", "label"]} label="Label" />
                <Text path={["duration", "value"]} label="Duration" placeholder="5 Days / 4 Nights" hint="Cards on the home and cab pages shorten “5 Days / 4 Nights” to “5D/4N”." />
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
              <PhotoField path={["seo", "ogImage"]} label="Share photo" nullable hint="Shown when the link is shared (WhatsApp, Facebook…). Empty uses the first photo below, or the site's photo if there are none." />
            </EditorSectionCard>

            <EditorSectionCard id="photos" title="Photos" text="The photos at the top of the page and in its gallery, in order.">
              <List path={["gallery"]} label="Photos" make={newImage} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
                {(p) => <ImageFields path={p} />}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="card" title="Card" text="How the tour looks on /tours/, the home page and in suggestions. Title, duration and price come from this tour.">
              <PhotoField path={["card", "image"]} label="Card photo" nullable hint="Empty shows a plain placeholder. Often the same as one of the photos above." />
              <IncludeIconPicker path={["card", "includes"]} label="Icons on the card" hint="Click an icon to show it on the tour's card; click again to remove it." />
              <Text path={["card", "route"]} label="Route" optional wide maxLength={200} placeholder="Shillong (1N) Cherrapunji (1N)" hint="Shown on the big cards of the package list pages (/meghalaya-tour-packages/ …)." />
              <LongText path={["card", "summary"]} label="Short description" optional rows={4} maxLength={1500} hint="A few sentences, on the big cards of the package list pages." />
            </EditorSectionCard>

            <EditorSectionCard id="prices" title="Prices" text="Shown in the booking box. The first price is the “Starting From” price on the cards.">
              <List path={["price", "tiers"]} label="Prices" make={newPriceTier} addLabel="Add price" title={(t: { name?: string; amount: number | null; unit: string }) => `${t.name ? `${t.name}: ` : ""}₹${t.amount ? formatAmount(t.amount) : "?"} ${t.unit}`}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" optional placeholder="Standard" />
                    <NumberField path={[...p, "amount"]} label="Amount" prefix="₹" nullable hint="Whole rupees, e.g. 12500. Shown as 12,500. Empty = not shown." />
                    <Text path={[...p, "unit"]} label="Per" placeholder="per person" />
                  </>
                )}
              </List>
              <Text path={["price", "note"]} label="Note under the prices" optional wide placeholder="Package price may vary at the time of booking." />
              <Text path={["price", "enquireLabel"]} label="Button text" optional hint="Empty uses the site's usual button text." />
              <Toggle path={["price", "onlineBooking"]} label="Book online" hint="On: customers can pay the advance online with “Book online”. Off: the page only takes enquiries (for custom tours you quote by hand)." />
            </EditorSectionCard>

            <EditorSectionCard id="page" title="Page sections" text="The main part of the page, top to bottom: overview, what's included, highlights, itinerary, hotels and any other text.">
              <BlockList path={["main"]} label="Sections" kinds={SECTION_KINDS} typeKey="kind" noun="section" />
            </EditorSectionCard>

            <EditorSectionCard id="inclusions" title="Included / excluded" text="The two lists under the main part of the page.">
              <Optional path={["inclusions"]} label="Show included / excluded" nullable make={() => ({ includedLabel: "Included", excludedLabel: "Excluded", included: [], excluded: [] })}>
                <Text path={["inclusions", "includedLabel"]} label="Included heading" />
                <Text path={["inclusions", "excludedLabel"]} label="Excluded heading" />
                <Lines path={["inclusions", "included"]} label="Included" rows={6} />
                <Lines path={["inclusions", "excluded"]} label="Excluded" rows={6} />
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="policies" title="Policies" text="Confirmation, cancellation, payment and refund rules, each in its own fold-out.">
              <List path={["policies"]} label="Policies" make={newPolicy} addLabel="Add policy" title={(p: { title: string }) => p.title || "New policy"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide placeholder="Cancellation Policy" />
                    <TourBlocks path={[...p, "blocks"]} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="faq" title="FAQs">
              <Optional path={["faq"]} label="Show FAQs" nullable make={() => ({ title: "Frequently Asked Questions", items: [newFaq()] })}>
                <Text path={["faq", "title"]} label="Heading" wide />
                <List path={["faq", "items"]} label="Questions" make={newFaq} addLabel="Add question" title={(q: { question: string }) => q.question || "New question"}>
                  {(p) => (
                    <>
                      <Text path={[...p, "question"]} label="Question" wide />
                      <InlineText path={[...p, "answer"]} label="Answer" />
                    </>
                  )}
                </List>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="reviews" title="Reviews" text="Reviews shown on the page. Their stars also go to Google with the tour.">
              <Optional path={["reviews"]} label="Show reviews" nullable make={() => ({ title: "Reviews", items: [newReview()] })}>
                <Text path={["reviews", "title"]} label="Heading" wide />
                <List path={["reviews", "items"]} label="Reviews" make={newReview} addLabel="Add review" title={(r: { name: string; rating: number }) => `${r.name || "New review"} · ${r.rating}★`}>
                  {(p) => (
                    <>
                      <Text path={[...p, "name"]} label="Name" />
                      <NumberField path={[...p, "rating"]} label="Stars" hint="0 to 5. 0 = no stars shown." />
                      <LongText path={[...p, "text"]} label="Review" rows={4} />
                    </>
                  )}
                </List>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="related" title="Suggested tours" text="Cards at the bottom of the page. Drafts can be picked; they show once published.">
              <Optional path={["related"]} label="Show suggested tours" nullable make={() => ({ title: "Suggested Tour Packages", slugs: [] as string[] })}>
                <Text path={["related", "title"]} label="Heading" wide />
                <List
                  path={["related", "slugs"]}
                  label="Tours"
                  make={() => ""}
                  addLabel="Add tour"
                  openNew
                  title={(slug: string) => tours.find((t) => t.value === slug)?.label ?? (slug || "Choose a tour")}
                >
                  {(p) => <Select path={p} label="Tour" wide options={pickable} />}
                </List>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="enquiry" title="Enquiry form" text="The form that opens from “Send Enquiry”.">
              <Text path={["enquiry", "formTitle"]} label="Form title" wide />
              <Row>
                <NumberField path={["enquiry", "adultsMax"]} label="Most adults" nullable hint="Empty uses the site's limit." />
                <NumberField path={["enquiry", "childrenMax"]} label="Most children" nullable hint="Empty uses the site's limit." />
              </Row>
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}
