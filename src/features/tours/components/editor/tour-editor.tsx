"use client";

/**
 * The tour edit form, in two tabs like the experience form:
 * - "Page content": the sections in the top-to-bottom order of the live page
 *   (/tours/<slug>/, drawn with the experience page design since 10 Dec 2026, see
 *   tour-as-experience.ts);
 * - "Settings": the address, what search engines show, and the card's own photo and route.
 *
 * Client decisions of 12 Dec 2026: each package carries its own hotels (the day plan is
 * one shared itinerary); the card's icons also show in the icon row at the top of the
 * page; one typed star rating shows on the cards and the page; the boxes the page
 * ignored (note under the prices, button text, section headings) are gone.
 *
 * The shared frame (action bar, save / publish, tabs, section menu, error list, leave
 * warning) is ContentEditor; this file only lays out the fields.
 */
import { HotelPicker, type HotelChoice } from "@/features/hotels/components/hotel-picker";
import { AttractionPicker, type AttractionChoice } from "@/features/attractions/components/attraction-picker";
import { LISTING_PAGE_LABELS, LISTING_PAGES } from "@/content/destinations/listing-pages";
import { MainDestinationSelect } from "@/features/destinations/components/editor/main-destination-select";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { formatAmount, tourSchema, type Tour } from "@/content/tours/schema";
import { tourPath } from "@/content/tours/slugs";
import { InlineText } from "@/features/admin-shell/components/block-editor";
import { ContentEditor, EditorSectionCard, EditorSubsection, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { Choices, getAt, ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Row, SearchChoices, Select, Text, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import type { Label } from "@/content/labels/schema";
import type { ThemeLists } from "@/content/themes/schema";
import { ThemePicker } from "@/features/settings/components/theme-picker";
import { IncludeIconPicker } from "./include-icon-picker";
import { issueFields } from "../../tours-admin.schema";
import type { AdminTour, TourOption } from "../../tours-admin.types";
import { blankTour, newDay, newFaq, newGoodToKnow, newImage, newPriceTier, newStay } from "./blanks";
import { ReviewsNote, type ReviewsNoteInfo } from "@/features/reviews/components/reviews-note";
import { TourBlocks } from "./tour-blocks";

const TABS: readonly EditorTab[] = [
  { id: "page", label: "Page content", text: "Sections in the top-to-bottom order of the live page.", href: tourPath },
  { id: "settings", label: "Settings", text: "The page address, what search engines show, and the card's own photo and route." },
];

const SECTIONS: readonly EditorSection[] = [
  // Page content, top to bottom.
  { tab: "page", id: "top", title: "Top of the page", roots: ["title", "duration", "card.rating"] },
  { tab: "page", id: "photos", title: "Photos", roots: ["gallery"] },
  { tab: "page", id: "icons", title: "Icon row", roots: ["card.includes"] },
  { tab: "page", id: "overview", title: "Overview", roots: ["card.summary", "highlights", "overview"] },
  { tab: "page", id: "packages", title: "Packages, prices & hotels", roots: ["price"] },
  { tab: "page", id: "itinerary", title: "Itinerary", roots: ["itinerary"] },
  { tab: "page", id: "included", title: "Included / Not included", roots: ["inclusions"] },
  { tab: "page", id: "know", title: "Good to know", roots: ["goodToKnow"] },
  { tab: "page", id: "reviews", title: "Reviews", roots: ["reviews"] },
  { tab: "page", id: "faq", title: "FAQs", roots: ["faq"] },
  { tab: "page", id: "related", title: "Suggested tours", roots: ["related"] },
  { tab: "page", id: "enquiry", title: "Enquiry form", roots: ["enquiry"] },
  // Settings.
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "where", title: "Where this tour shows", roots: ["destinations", "mainDestination", "pages", "showOn", "themes", "thingsThemes", "labels"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
  { tab: "settings", id: "card", title: "Card", roots: ["card"] },
];

const NAMES: Record<string, string> = {
  duration: "Duration", value: "Value", rating: "Star rating", average: "Stars", count: "Number of ratings", ogImage: "Share photo", description: "Description", gallery: "Photo", card: "Card",
  includes: "Icons", summary: "Intro summary", route: "Route", price: "Packages", tiers: "Package", amount: "Price", unit: "Per", stays: "Hotel", place: "Place", names: "Hotels",
  highlights: "Highlight", overview: "Overview", itinerary: "Day", items: "Item", days: "Day", notes: "Note", attractions: "Attractions on this day",
  blocks: "Block", content: "Text", head: "Header", rows: "Row", caption: "Caption", inclusions: "Included / Not included", included: "Included", excluded: "Not included",
  goodToKnow: "Good to know", faq: "FAQs", reviews: "Reviews", related: "Suggested tours", slugs: "Tour", enquiry: "Enquiry form",
  formTitle: "Form title", adultsMax: "Most adults", childrenMax: "Most children",
  destinations: "Destination", mainDestination: "Main destination", pages: "Show on", showOn: "Show on", themes: "Themes", thingsThemes: "Themes on the Things to do page", labels: "Labels",
};

const check = (data: Tour) => {
  const parsed = tourSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function TourEditor({
  initial,
  canEdit,
  tours,
  labels,
  destinations,
  themes,
  reviews,
  hotels,
  attractions,
}: {
  /** null = adding a new tour. */
  initial: AdminTour | null;
  canEdit: boolean;
  /** Every tour (drafts too) that can be suggested. */
  tours: TourOption[];
  /** Every label (Admin → Labels). */
  labels: Label[];
  /** Every destination (drafts too, marked), to tick where the tour shows. */
  destinations: { value: string; label: string }[];
  /** Every theme (Admin → Themes). */
  /** The tour and experience theme lists (Admin → Themes). */
  themes: Pick<ThemeLists, "tours" | "experiences">;
  /** Its reviews in Admin → Reviews, for the note where they used to be typed. */
  reviews: ReviewsNoteInfo;
  /** Every hotel (Admin → Hotels), for the packages' stops. */
  hotels: HotelChoice[];
  /** Every attraction (Admin → Attractions), for the itinerary days. */
  attractions: AttractionChoice[];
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
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
    >
      {({ data, isNew }) => {
        const pickable = tours.filter((t) => t.value !== data.slug);
        return (
          <>
            {/* ------------------------------------------------ Page content */}

            <EditorSectionCard id="top" title="Top of the page" text="The title, the duration and the star rating.">
              <Text path={["title"]} label="Title" wide hint="The big heading on the page and the title on its cards." />
              <Optional path={["duration"]} label="Show a duration" make={() => ({ label: "Duration", value: "" })} nullable>
                <Text path={["duration", "value"]} label="Duration" placeholder="5 Days / 4 Nights" hint="Shown at the top, first in the icon row, and on the cards (shortened to “5D/4N” on the home and cab pages)." />
              </Optional>
              <Optional path={["card", "rating"]} label="Show a star rating" make={() => ({ average: 5, count: 0 })}>
                <Row>
                  <NumberField path={["card", "rating", "average"]} label="Stars" step={0.1} hint="From 0 to 5, e.g. 4.8. Shown here and on the tour's cards." />
                  <NumberField path={["card", "rating", "count"]} label="Number of ratings" hint="Shown in brackets, e.g. (126)." />
                </Row>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="photos" title="Photos" text="The photos under the title, in order. The tour's cards show the same photos: photo 1 is the card's first photo (/tours/, the home page, destinations, suggestions), and also the share photo when none is set in Settings.">
              <List path={["gallery"]} label="Photos" make={newImage} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
                {(p) => <ImageFields path={p} />}
              </List>
            </EditorSectionCard>

            <EditorSectionCard
              id="icons"
              title="Icon row"
              text="The row of icons under the photos: the duration, then the icons chosen here, then “Book with a 30% advance” when the tour can be booked online. The same icons show on the tour's cards."
            >
              <IncludeIconPicker path={["card", "includes"]} label="Icons" hint="Click an icon to show it; click again to remove it." />
            </EditorSectionCard>

            <EditorSectionCard id="overview" title="Overview" text="The “About this tour” section.">
              <LongText
                path={["card", "summary"]}
                label="Intro summary"
                optional
                rows={4}
                maxLength={1500}
                hint="Shown bold at the top of the Overview, and on the big cards of the package list pages. Empty uses the first line of the text below."
              />
              <Lines path={["highlights"]} label="Highlights" rows={6} hint="One per line: the numbered list under the intro summary." />
              <EditorSubsection title="Text" text="The paragraphs under the highlights (behind “Read more” when long). Bold, links and tables show as plain text.">
                <TourBlocks path={["overview"]} />
              </EditorSubsection>
            </EditorSectionCard>

            <EditorSectionCard
              id="packages"
              title="Packages, prices & hotels"
              text="What visitors choose from (e.g. Standard, Deluxe, Premium). Each package has its price and its own hotels; every package shows the same day plan (Itinerary below). The cheapest price is the “Starting from” price on the cards."
            >
              <List
                path={["price", "tiers"]}
                label="Packages"
                make={newPriceTier}
                addLabel="Add package"
                title={(t: { name?: string; amount: number | null; unit: string }) => `${t.name || "Package"}: ${t.amount ? `₹${formatAmount(t.amount)} ${t.unit}` : "price on request"}`}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Package name" optional placeholder="Standard" />
                    <NumberField path={[...p, "amount"]} label="Price" prefix="₹" nullable hint="Whole rupees, e.g. 12500. Empty: “price on request” (the visitor sends a query)." />
                    <Text path={[...p, "unit"]} label="Per" placeholder="per person" />
                    <LongText path={[...p, "description"]} label="Description" optional rows={2} maxLength={300} hint="On this package's card. Say what it includes." />
                    <List
                      path={[...p, "stays"]}
                      label="Hotels"
                      make={newStay}
                      addLabel="Add stop"
                      title={(s: { place: string; names: string; hotels?: string[]; similar?: boolean }) => [s.place, stopTitle(s, hotels)].filter(Boolean).join(": ") || "New stop"}
                    >
                      {(sp) => <StopFields path={sp} hotels={hotels} />}
                    </List>
                  </>
                )}
              </List>
              <Toggle path={["price", "onlineBooking"]} label="Book online" hint="On: customers can pay a 30% advance online with “Book now”. Off: the page only takes enquiries (for custom tours you quote by hand)." />
            </EditorSectionCard>

            <EditorSectionCard id="itinerary" title="Itinerary" text="The day plan, shown inside every package.">
              <List path={["itinerary"]} label="Days" make={newDay} addLabel="Add day" title={(d: { title?: string }, i) => d.title || `Day ${i + 1}`}>
                {(dp) => (
                  <>
                    <Text path={[...dp, "title"]} label="Day title" optional wide placeholder="Day 1: Guwahati to Shillong" />
                    <Lines path={[...dp, "items"]} label="What happens" rows={5} hint="One stop per line." />
                    <Lines path={[...dp, "notes"]} label="Notes" rows={2} hint="Added under the last stop, e.g. “Overnight stay in Shillong”." />
                    <AttractionPicker path={[...dp, "attractions"]} attractions={attractions} kind="tour" />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="included" title="Included / Not included" text="The green “Included” and light “Not included” cards.">
              <Optional path={["inclusions"]} label="Show included / not included" nullable make={() => ({ included: [], excluded: [] })}>
                <Lines path={["inclusions", "included"]} label="Included" rows={6} />
                <Lines path={["inclusions", "excluded"]} label="Not included" rows={6} />
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="know" title="Good to know" text="Headed notes, in order: getting there, confirmation, cancellation, payment, refunds… Bold, links and tables show as plain text.">
              <List path={["goodToKnow"]} label="Notes" make={newGoodToKnow} addLabel="Add note" title={(s: { title: string }) => s.title || "New note"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide placeholder="Cancellation Policy" />
                    <TourBlocks path={[...p, "blocks"]} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="reviews" title="Reviews" text="Customer reviews, under the star rating. Each is written once in Admin → Reviews and shows here and on the destinations this tour ticks. They don't change the rating at the top (typed in Top of the page; also the rating Google gets).">
              <ReviewsNote subject="tour" slug={initial?.slug ?? ""} info={reviews} />
            </EditorSectionCard>

            <EditorSectionCard id="faq" title="FAQs">
              <Optional path={["faq"]} label="Show FAQs" nullable make={() => ({ items: [newFaq()] })}>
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

            <EditorSectionCard id="enquiry" title="Enquiry form" text="The form that opens from “Send query” and the enquiry buttons.">
              <Text path={["enquiry", "formTitle"]} label="Form title" wide />
              <Row>
                <NumberField path={["enquiry", "adultsMax"]} label="Most adults" nullable hint="Empty uses the site's limit." />
                <NumberField path={["enquiry", "childrenMax"]} label="Most children" nullable hint="Empty uses the site's limit." />
              </Row>
            </EditorSectionCard>

            {/* ------------------------------------------------ Settings */}

            <EditorSectionCard id="address" title="Page address" text="Tours and experiences share these addresses.">
              {isNew ? (
                <Text path={["slug"]} label="Address" wide hint="The end of the page address: /tours/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">/tours/{data.slug}/</span> (fixed)
                </p>
              )}
            </EditorSectionCard>

            <EditorSectionCard
              id="where"
              title="Where this tour shows"
              text={
                <p>
                  Tick the destinations this tour belongs to, choose which of their pages list it, what it&apos;s about (themes), and its labels. Each ticked destination lists the
                  tour by itself, with these themes as its filter chips; the destination only arranges the order.
                </p>
              }
            >
              <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The destinations whose pages list this tour. Type the first letters to find one; draft destinations are marked." />
              <MainDestinationSelect destinations={destinations} ticked={data.destinations} current={data.mainDestination} />
              <Choices
                path={["pages"]}
                label="Show on the destination's"
                options={LISTING_PAGES.map((p) => ({ value: p, label: LISTING_PAGE_LABELS[p] }))}
                hint="Which pages of each ticked destination list this tour: any mix, at least one. On the Attractions page its labels decide the rows (Top experiences, Popular tours, More tours). A tour labelled for “Top tours” (Popular) is in that row on the main page either way."
              />
              <ThemePicker
                path={["themes"]}
                kind="tours"
                themes={themes.tours}
                hint="The filter chips this tour shows under on the Tours page, and its theme pages (such as …/tours/family/). From the tour themes on Admin → Themes."
              />
              {data.pages?.includes("things") ? (
                <ThemePicker
                  path={["thingsThemes"]}
                  kind="experiences"
                  label="Themes on the Things to do page"
                  themes={themes.experiences}
                  hint="The filter chips this tour shows under on the Things to do page. From the experience themes on Admin → Themes (Trekking, Camping…)."
                />
              ) : null}
              <Choices
                path={["labels"]}
                label="Labels"
                options={labels.map((l) => ({ value: l.id, label: l.badge ? `${l.name} (badge)` : l.name }))}
                hint="Popular, Recommended, New… A destination's “Top tours” (and “Top things to do”, for short tours) shows the tours with the label it chose. A label with its badge on shows on this tour's cards. Labels are made on Admin → Labels."
              />
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
              <PhotoField path={["seo", "ogImage"]} label="Share photo" nullable hint="Shown when the link is shared (WhatsApp, Facebook…). Empty uses the first photo, or the site's photo if there are none." />
            </EditorSectionCard>

            <EditorSectionCard
              id="card"
              title="Card"
              text="The tour's card on /tours/, the home page, destinations and in suggestions. Its photos, title, duration, price, icons, rating and summary come from the Page content tab; only the route is the card's own."
            >
              <Text path={["card", "route"]} label="Route" optional wide maxLength={200} placeholder="Shillong (1N) Cherrapunji (1N)" hint="On the big cards of the package list pages (/meghalaya-tour-packages/ …), and how destinations find the tours that visit an attraction." />
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}

/** A stop's hotels in its list row: the picked ones' names, else the older typed line. */
function stopTitle(s: { names: string; hotels?: string[]; similar?: boolean }, hotels: readonly HotelChoice[]): string {
  if (!s.hotels?.length) return s.names;
  const names = s.hotels.map((slug) => hotels.find((h) => h.slug === slug)?.name ?? slug);
  return `${names.join(", ")}${s.similar ? " or similar" : ""}`;
}

/**
 * One stop of a package (16 Dec 2026): its place, the hotels picked from Admin → Hotels and
 * "or similar". A stop saved before then shows its typed line until hotels are picked.
 */
function StopFields({ path, hotels }: { path: Path; hotels: readonly HotelChoice[] }) {
  const { data } = useEditor();
  const stop = (getAt(data, path) ?? {}) as { place?: string; names?: string; hotels?: string[] };
  const typed = !stop.hotels?.length && stop.names?.trim() ? stop.names.trim() : "";
  return (
    <>
      <Text path={[...path, "place"]} label="Place" placeholder="Shillong" />
      <HotelPicker path={[...path, "hotels"]} place={stop.place ?? ""} hotels={hotels} />
      {typed ? (
        <p className="rounded-lg bg-fog/70 px-3 py-2 text-[0.85rem] text-moss sm:col-span-2">
          Typed before the hotel list: <span className="text-ink">{typed}</span>. The page shows this line until hotels are picked above.
        </p>
      ) : null}
      <Toggle path={[...path, "similar"]} label="“or similar”" hint="On: the page adds “or similar” after the hotels." />
    </>
  );
}
