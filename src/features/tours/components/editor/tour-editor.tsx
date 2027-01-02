"use client";

/**
 * The tour edit form: one editor for tours and experiences (client decisions, 18 Dec 2026).
 * Three tabs: "Page content" in the exact top-to-bottom order of the live /tours/<slug>/ page, and
 * "Inventory" (adult and child places of each package, by date; 30 Dec 2026) and "Settings" (type, payment, address, where it shows, search engines, card, enquiry form).
 *
 * Every tour has experience-style packages: each with its own prices, day plan and stays, and a
 * "Copy day plan from" control so a plan is typed once. The type (Tour / Experience) only names
 * it in the admin; payment is in full or an advance of a percentage, per tour.
 *
 * The shared frame (action bar, save / publish, tabs, section menu, error list, leave warning)
 * is ContentEditor. People with view access only see it read-only.
 */
import { useCallback, useState } from "react";
import { HotelPicker, type HotelChoice } from "@/features/hotels/components/hotel-picker";
import { AttractionPicker, type AttractionChoice } from "@/features/attractions/components/attraction-picker";
import { LinkPagesProvider, PageLinkPicker } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { MainDestinationSelect } from "@/features/destinations/components/editor/main-destination-select";
import { makeGaps } from "@/features/sections/components/added-sections-editor";
import { TOUR_SLOTS } from "@/features/tours/tour-slots";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { CABS_DEFAULT_MAX, FACT_ICONS, type ItineraryDay } from "@/content/experiences/schema";
import { lengthGroupOf, pagesForType, unifiedTourSchema, type TourType, type UnifiedTour } from "@/content/tours/unified-schema";
import { tourPath } from "@/content/tours/slugs";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { CodedAddress, Choices, describedBy, FieldShell, fieldId, getAt, ImageFields, Lines, List, LongText, NumberField, Optional, SearchChoices, Select, SharePhotoField, Text, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { PhotoList } from "@/features/admin-shell/components/photo-list";
import { inputClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { DEFAULT_PEOPLE_TILES, PER_UNIT_MAX } from "@/features/experiences/pricing";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import type { Label } from "@/content/labels/schema";
import type { ThemeLists } from "@/content/themes/schema";
import { ThemePicker } from "@/features/settings/components/theme-picker";
import { RelatedPicker } from "@/features/experiences/components/editor/related-picker";
import type { RelatedChoice } from "@/features/experiences/related-choice.types";
import { newDay, newHotel, newImage, newPackage, newPriceOption, newStop } from "@/features/experiences/components/editor/blanks";
import { SubjectReviews, type SubjectReviewsInfo } from "@/features/reviews/components/subject-reviews";
import { InventoryTab } from "./inventory-fields";
import { IncludeIconPicker } from "./include-icon-picker";
import { PackageSwitcher } from "./package-switcher";
import { blankTour } from "./one-tour-blanks";
import { checkTourDraft, issueFields, TOUR_TYPE_LABELS, TOUR_TYPES } from "../../tours-admin.schema";
import { tourGoodToAdd } from "../../tour-missing";
import type { AdminTour } from "../../tours-admin.types";

const TABS: readonly EditorTab[] = [
  { id: "page", label: "Page content", text: "Sections in the exact top-to-bottom order of the live page.", href: tourPath },
  { id: "inventory", label: "Inventory", text: "How many adults and children each package takes on each date, so online booking never sells more than you have." },
  { id: "settings", label: "Settings", text: "Type, payment, the page address, where it shows, search engines, its card and the enquiry form." },
];

const SECTIONS: readonly EditorSection[] = [
  // Page content, top to bottom.
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "categories", "location", "duration"] },
  { tab: "page", id: "photos", title: "Photos", roots: ["gallery"] },
  { tab: "page", id: "facts", title: "Key facts", roots: ["facts"] },
  { tab: "page", id: "overview", title: "Overview", roots: ["summary", "highlights", "description"] },
  // Three sections since 18 Dec 2026 (client: one stacked card was confusing); the day plan
  // and stays still live inside each package.
  { tab: "page", id: "packages", title: "Packages & prices", roots: ["packages"] },
  { tab: "page", id: "itinerary", title: "Itinerary", roots: ["packages.*.itinerary"] },
  { tab: "page", id: "stays", title: "Stays", roots: ["packages.*.hotels"] },
  { tab: "page", id: "included", title: "What’s included", roots: ["includes", "excludes"] },
  { tab: "page", id: "know", title: "Good to know", roots: ["meetingPoint", "importantInfo", "notSuitableFor"] },
  { tab: "page", id: "reviews", title: "Reviews", roots: ["rating"] },
  { tab: "page", id: "faqs", title: "FAQs", roots: ["faqs"] },
  { tab: "page", id: "links", title: "Related & links", roots: ["relatedTitle", "related", "tagGroups"] },
  // Inventory.
  { tab: "inventory", id: "closed", title: "Not available now", roots: ["notAvailable"] },
  { tab: "inventory", id: "stock-fill", title: "Fill dates", roots: [] },
  { tab: "inventory", id: "stock-dates", title: "Dates", roots: [] },
  // Settings.
  { tab: "settings", id: "type", title: "Type & payment", roots: ["type", "payment"] },
  { tab: "settings", id: "guests", title: "Kids’ ages", roots: ["kidsAge"] },
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "where", title: "Where it shows", roots: ["destinations", "mainDestination", "pages", "showOn", "themes", "thingsThemes", "labels"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
  { tab: "settings", id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
  { tab: "settings", id: "card", title: "Card", roots: ["card"] },
  { tab: "settings", id: "enquiry", title: "Enquiry form", roots: ["enquiry"] },
];

/** Where staff can add their own sections (30 Dec 2026). */
const GAPS = makeGaps([{ path: ["added"], slots: TOUR_SLOTS }]);

/** Which part of the page each section edits, for the live preview beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<UnifiedTour> = {
  kind: "tour",
  targets: {
    hero: "top",
    photos: 'section[aria-label="Photos"]',
    facts: 'section[aria-label="Key details"]',
    overview: "#overview",
    packages: "#packages",
    itinerary: "#itinerary",
    stays: "#stays",
    included: "#included",
    know: "#know",
    reviews: "#reviews",
    faqs: "#faq",
    links: '[aria-labelledby="related-title"]',
  },
  // A new tour gets its address when it is added.
  prepare: (tour) => (tour.slug ? tour : { ...tour, slug: "new-tour" }),
};

const FACT_ICON_LABELS: Record<(typeof FACT_ICONS)[number], string> = {
  cancel: "Free cancellation",
  "pay-later": "Pay later",
  duration: "Duration",
  guide: "Guide",
  pickup: "Pickup",
  confirm: "Confirmation",
  group: "Group",
  hotel: "Hotel",
  breakfast: "Breakfast",
  camping: "Camping",
  sightseeing: "Sightseeing",
  activities: "Activities",
  included: "Tick (anything included)",
};

type PricingMode = UnifiedTour["packages"][number]["pricingMode"];
/** How a package can be priced, in the order of its list. */
const PRICING_LABELS: Record<PricingMode, string> = {
  group: "Total price for the whole group",
  "per-unit": "Fixed price per person (adult / child)",
  "per-person-by-size": "Price per person that changes with group size",
  "per-cab": "Price per cab",
};

const NAMES: Record<string, string> = {
  title: "Title", slug: "Address", notAvailable: "Not available now", message: "Message", on: "Switch", seo: "Search engines", location: "Place", name: "Name", region: "Region", href: "Link",
  duration: "Duration", type: "Type", label: "Label", summary: "Summary", labels: "Labels", categories: "Categories", pages: "Show on", showOn: "Show on",
  destinations: "Destination", mainDestination: "Main destination", themes: "Themes on the Tours page", thingsThemes: "Themes on the Things to do page",
  gallery: "Photo", src: "Photo address", alt: "Description", facts: "Key fact", icon: "Icon", text: "Text",
  highlights: "Highlights", description: "Description", includes: "Included", excludes: "Not included", heading: "Subheading", notSuitableFor: "Not suitable for",
  importantInfo: "Good-to-know group", items: "Notes", meetingPoint: "Meeting point",
  packages: "Package", chips: "Facts", pricingMode: "Pricing", childPricing: "Children pay", childPrice: "Child price", askGroupSize: "Show Group size", maxTravellers: "Most travellers", groupSizeTitle: "Group size heading", travellersLabel: "Counter label", peopleTiles: "Price tiles",
  priceOptions: "Price", cab: "Cab", seats: "People in one cab", max: "at most", models: "Cab models", photo: "Cab photo", guests: "People", min: "at least",
  price: "Price", compareAt: "Was price", who: "Price for", itinerary: "Day", attractions: "Attractions on this day", stops: "Stop", time: "Time", kind: "Kind", tags: "Tags",
  hotels: "Stay", place: "Town", stars: "Stars", nights: "Nights", image: "Photo", images: "Photo",
  rating: "Rating", average: "Average", count: "Number of ratings", breakdown: "Score", score: "Score",
  faqs: "FAQ", question: "Question", answer: "Answer", related: "You might also like", relatedTitle: "Heading of the row", tagGroups: "Link block", links: "Link",
  kidsAge: "Kids’ ages", from: "Kids from age", to: "Kids up to age",
  payment: "Payment", mode: "How customers pay", percent: "Advance",
  enquiry: "Enquiry form", formTitle: "Form title", card: "Card", route: "Route",
};

/**
 * Tour, Experience or Both (20 Dec 2026). Both sets `bothTypes` and keeps `type` as it was, so the
 * page's wording and reviews stay those of what it was before. Since 21 Dec 2026 it is also where
 * it is listed (client decision): Tour → each ticked destination's Tours page, Experience → its
 * Things to do page, Both → both; the stored pages follow it (pagesForType). While adding, the
 * length and payment still on the old type's starting values move to the new type's.
 */
function TypeSelect({ isNew }: { isNew: boolean }) {
  const { data, set, disabled } = useEditor();
  const tour = data as UnifiedTour;
  const value = tour.bothTypes ? "both" : tour.type;
  const hint = `Decides where it is listed: Tour on each ticked destination's Tours page, Experience on its Things to do page, Both on both. Also the Tours list's filter here (All · Tours · Experiences)${
    tour.bothTypes ? `. Its page wording and reviews stay those of ${tour.type === "experience" ? "an experience" : "a tour"}` : ""
  }.`;
  return (
    <FieldShell id={fieldId(["type"])} label="Type" hint={hint}>
      <select
        id={fieldId(["type"])}
        aria-describedby={describedBy(fieldId(["type"]), undefined, hint)}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          if (next === "both") set(["bothTypes"], true);
          else {
            set(["type"], next);
            set(["bothTypes"], undefined);
            if (isNew) {
              const from = blankTour(tour.type);
              const to = blankTour(next as TourType);
              if (tour.duration.type === from.duration.type) set(["duration", "type"], to.duration.type);
              if (JSON.stringify(tour.payment) === JSON.stringify(from.payment)) set(["payment"], to.payment);
            }
          }
          // Where it is listed follows the type, so the theme boxes below show or hide at once.
          set(["pages"], pagesForType(next === "both" ? { type: tour.type, bothTypes: true } : { type: next as TourType }));
        }}
        className={`${inputClass(false)} appearance-auto`}
      >
        {TOUR_TYPES.map((t) => (
          <option key={t} value={t}>
            {TOUR_TYPE_LABELS[t]}
          </option>
        ))}
        <option value="both">Both</option>
      </select>
    </FieldShell>
  );
}

const check = (data: UnifiedTour) => {
  const parsed = unifiedTourSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** A draft needs only its title and address. */
const checkDraft = (data: UnifiedTour) => {
  const checked = checkTourDraft(data);
  return checked.ok ? null : checked.fields;
};

export function TourEditor({
  initial,
  canEdit,
  relatedChoices,
  labels,
  destinations,
  themes,
  reviews,
  hotels,
  attractions,
  linkPages,
}: {
  /** null = adding a new tour. */
  initial: AdminTour | null;
  canEdit: boolean;
  /** Every other tour (any type, drafts too, marked), for "You might also like". */
  relatedChoices: RelatedChoice[];
  /** Every label (Admin → Labels). */
  labels: Label[];
  /** Every destination (drafts too, marked). */
  destinations: { value: string; label: string }[];
  /** The tour and experience theme lists (Admin → Themes). */
  themes: Pick<ThemeLists, "tours" | "experiences">;
  /** Its reviews (the same ones as in Admin → Reviews), added and changed in the Reviews section. */
  reviews: SubjectReviewsInfo;
  /** Every hotel (Admin → Hotels), for the packages' stays. */
  hotels: HotelChoice[];
  /** Every attraction (Admin → Attractions), for the packages' itinerary days. */
  attractions: AttractionChoice[];
  /** Every page a link can open (the link blocks at the bottom). */
  linkPages: LinkablePage[];
}) {
  const linkTitle = (l: { href: string }) => linkPages.find((pg) => pg.href === l.href)?.title ?? (l.href || "New link");
  const themeOptions = [
    ...themes.tours.map((t) => ({ value: t.id, label: `${t.name} (tours)` })),
    ...themes.experiences.filter((t) => !themes.tours.some((o) => o.id === t.id)).map((t) => ({ value: t.id, label: `${t.name} (things to do)` })),
  ];
  // The review subject until reviews move to the one tour list (step 4).
  const reviewSubject = initial?.tour.type === "experience" ? "experience" : "tour";

  const shownReviews = reviews.items && reviews.items.filter((r) => r.status === "published").length;
  const goodToAdd = useCallback((tour: UnifiedTour) => tourGoodToAdd(tour, shownReviews), [shownReviews]);

  return (
    <LinkPagesProvider pages={linkPages}>
      <ContentEditor<UnifiedTour>
        bodyKey="tour"
        api={`${ADMIN_API}/tours/`}
        adminPath={ADMIN_PATHS.tours}
        publicPath={tourPath}
        initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.tour }}
        blank={() => blankTour("tour")}
        check={check}
        checkDraft={checkDraft}
        goodToAdd={goodToAdd}
        canEdit={canEdit}
        tabs={TABS}
        sections={SECTIONS}
        names={NAMES}
        gaps={GAPS}
        livePreview={LIVE_PREVIEW}
      >
        {({ data, isNew, version }) => (
          <>
            {/* ------------------------------------------------ Page content */}

            <EditorSectionCard id="hero" title="Top of the page" text="The title, tags and place shown at the top, and its length. Labels (and the ribbon by the title) are in Settings → Where it shows.">
              <Text path={["title"]} label="Title" wide />
              <Select
                path={["duration", "type"]}
                label="Length"
                options={[
                  { value: "hourly", label: "A few hours" },
                  { value: "day", label: "One day" },
                  { value: "multi", label: "Several days" },
                ]}
                hint="Also its group in the length filters (a day or less, 2–3 days, 4 days or more)."
              />
              <Text path={["duration", "label"]} label="Duration text" hint="Shown on its cards, e.g. “5 Days / 4 Nights” or “3 hours”. On the page itself the length is the Duration icon in Key facts. For several days, the number of days here sets its length group." />
              <Text path={["location", "name"]} label="Place" optional hint="Shown under the title, e.g. “Dawki”. Empty leaves it out." />
              <Text path={["location", "region"]} label="Region" optional hint="e.g. “Meghalaya”." />
              <Text path={["location", "href"]} label="Place link" optional wide hint="Optional destination or place page path, e.g. /destinations/meghalaya/." />
              <Lines path={["categories"]} label="Category tags" rows={3} hint="Shown as outlined pills above the title, e.g. “Day trips”, “Boat rides”." />
            </EditorSectionCard>

            <EditorSectionCard id="photos" title="Photos" text="The photo gallery under the title. Photo 1 is also the cover and the first photo of its cards.">
              <PhotoList path={["gallery"]} label="Photos" min={1} />
            </EditorSectionCard>

            <EditorSectionCard id="facts" title="Key facts" text="The row of icon pills right under the photos. The payment line (“Pay in full”, “Book with a 30% advance”) is added by itself from Settings → Type & payment.">
              <List path={["facts"]} label="Facts" make={() => ({ icon: "duration" as const, title: "", text: "" })} addLabel="Add fact" title={(f: { title: string }) => f.title || "New fact"}>
                {(p) => (
                  <>
                    <Select path={[...p, "icon"]} label="Icon" options={FACT_ICONS.map((i) => ({ value: i, label: FACT_ICON_LABELS[i] }))} />
                    <Text path={[...p, "title"]} label="Label" hint="Short pill text, e.g. “Free cancellation”." />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="overview" title="Overview" text="The “About this tour” section. Plain text.">
              <LongText path={["summary"]} label="Intro summary" rows={3} hint="Shown bold at the top of Overview, and on cards." />
              <Lines path={["highlights"]} label="Highlights" rows={5} hint="Numbered list under the intro summary." />
              <Lines path={["description"]} label="Description" paragraphs rows={8} hint="Longer paragraphs under Highlights (behind “Read more” if long)." />
            </EditorSectionCard>

            <EditorSectionCard id="packages" title="Packages & prices" text="What visitors choose from: each package's name, prices and how it's booked. Each package's day plan and hotels are in the next two sections, Itinerary and Stays.">
              <List
                path={["packages"]}
                label="Packages"
                hint="Click a package to open or close it."
                make={newPackage}
                min={1}
                addLabel="Add package"
                title={(k: { name: string }) => k.name || "New package"}
                heading={{ noun: "Package", note: packageNote }}
              >
                {(p) => <PackageFields path={p} />}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="itinerary" title="Itinerary" text="The day plan shown when a visitor picks a package. Each package has its own: pick one below. Type a plan once, then copy it into the other packages with “Copy day plan from”.">
              <PackageSwitcher what="day plan" count={(p) => plural((p as { itinerary?: unknown[] }).itinerary?.length ?? 0, "day", "days")}>
                {(path) => <ItineraryFields path={path} attractions={attractions} />}
              </PackageSwitcher>
            </EditorSectionCard>

            <EditorSectionCard id="stays" title="Stays" text="The hotels shown when a visitor picks a package. Each package has its own: pick one below. Hotels are picked from Admin → Hotels, which hold their photos and stars.">
              <PackageSwitcher what="stays" count={(p) => plural((p as { hotels?: unknown[] }).hotels?.length ?? 0, "stay", "stays")}>
                {(path) => <StaysFields path={path} hotels={hotels} />}
              </PackageSwitcher>
            </EditorSectionCard>

            <EditorSectionCard id="included" title="What’s included" text="The green “Included” and light “Not included” cards.">
              <Lines path={["includes"]} label="Included" rows={5} />
              <Lines path={["excludes"]} label="Not included" rows={4} />
            </EditorSectionCard>

            <EditorSectionCard id="know" title="Good to know" text="Meeting point, important notes, and who it is not suitable for. Plain text.">
              <Optional path={["meetingPoint"]} label="Has a meeting point" make={() => ({ title: "", text: "" })}>
                <Text path={["meetingPoint", "title"]} label="Heading" wide />
                <LongText path={["meetingPoint", "text"]} label="Where to meet" rows={3} />
              </Optional>
              <List path={["importantInfo"]} label="Important notes" make={() => ({ title: "", items: [] as string[] })} addLabel="Add group" title={(g: { title: string }) => g.title || "New group"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide />
                    <Lines path={[...p, "items"]} label="Notes" />
                  </>
                )}
              </List>
              <Lines path={["notSuitableFor"]} label="Not suitable for" rows={3} hint="Shown as pills inside Good to know." />
            </EditorSectionCard>

            <EditorSectionCard id="reviews" title="Reviews" text="Its reviews: add, change, hide or delete them here (they also appear in Admin → Reviews). The star rating in the Reviews section, on its cards and for Google is their average; with no shown reviews, no stars show anywhere.">
              <SubjectReviews subject={reviewSubject} slug={initial?.slug ?? null} {...reviews} />
            </EditorSectionCard>

            <EditorSectionCard id="faqs" title="FAQs">
              <List path={["faqs"]} label="Questions" make={() => ({ question: "", answer: "" })} addLabel="Add question" title={(q: { question: string }) => q.question || "New question"}>
                {(p) => (
                  <>
                    <Text path={[...p, "question"]} label="Question" wide />
                    <LongText path={[...p, "answer"]} label="Answer" rows={3} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="links" title="Related & links" text="The “You might also like” row and the link blocks at the bottom of the page.">
              <Text path={["relatedTitle"]} label="Heading of the row" optional placeholder="You might also like" maxLength={120} hint="Left empty, the website shows “You might also like”." wide />
              <RelatedPicker
                path={["related"]}
                label="Tours in the row"
                choices={relatedChoices}
                destinations={destinations}
                themes={themeOptions}
                ownLength={lengthGroupOf(data.duration)}
                hint="Exactly these, in this order: nothing is added by itself. Filter the search by type, length, destination and theme. Drafts are skipped on the website."
              />
              <List path={["tagGroups"]} label="Link blocks at the bottom" make={() => ({ title: "", links: [{ label: "", href: "" }] })} addLabel="Add link block" title={(g: { title: string }) => g.title || "New link block"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide />
                    <List path={[...p, "links"]} label="Links" make={() => ({ label: "", href: "" })} min={1} addLabel="Add link" title={linkTitle}>
                      {(lp) => <PageLinkPicker path={[...lp, "href"]} label="Opens (the link shows this page's title)" />}
                    </List>
                  </>
                )}
              </List>
            </EditorSectionCard>

            {/* ------------------------------------------------ Inventory */}

            <EditorSectionCard id="closed" title="Not available now" text="For a tour that is stopped for a while. Its page stays published, so Google and old links keep working, but it can't be booked and no date can be chosen. The dates filled in below are kept. Press Save at the top to apply it.">
              <Toggle path={["notAvailable", "on"]} label="This tour is not available now" hint="On: the page shows the message below, and “Not available now” in place of “Book now” and “Send query”." />
              <Text path={["notAvailable", "message"]} label="Message on the page" optional wide maxLength={200} placeholder={`This ${data.type} is not available right now. Please check back later.`} hint="Leave empty for the standard words (shown greyed). E.g. “Closed for the monsoon. Bookings open again in October.”" />
            </EditorSectionCard>

            <InventoryTab tourId={initial?.id ?? null} version={String(version)} canEdit={canEdit} />

            {/* ------------------------------------------------ Settings */}

            <EditorSectionCard id="type" title="Type & payment" text="What it's called in the admin, and how customers pay when they book online.">
              <TypeSelect isNew={isNew} />
              <PaymentFields />
            </EditorSectionCard>

            <EditorSectionCard id="guests" title="Kids’ ages" text="Shown in the booking form’s Travellers box, beside Adults and Kids. Older than this is an adult. Kids pay the package's child price, or the full price when it has none.">
              <NumberField path={["kidsAge", "from"]} label="Kids from age" optional min={0} hint="Younger kids go free, and the page and booking form say so. E.g. 6: “Kids up to age 5 go free.” Empty: every kid pays." />
              <NumberField path={["kidsAge", "to"]} label="Kids up to age" optional min={0} hint="E.g. 12: the form shows Kids (age 6–12) and Adults (age 13+)." />
            </EditorSectionCard>

            <EditorSectionCard id="address" title="Page address" text="Every tour lives at /tours/<address>/.">
              {isNew ? (
                <CodedAddress path={["slug"]} titlePath={["title"]} folder="/tours/" kind="tour" />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">{tourPath(data.slug)}</span> (fixed)
                </p>
              )}
            </EditorSectionCard>

            <EditorSectionCard
              id="where"
              title="Where it shows"
              text={
                <p>
                  Tick the destinations it belongs to, its themes and its labels. Each ticked destination lists it by itself (on the pages its Type says), with these themes as its
                  filter chips; the destination only arranges the order.
                </p>
              }
            >
              <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The destinations whose pages list it. Type the first letters to find one; draft destinations are marked." />
              <MainDestinationSelect destinations={destinations} ticked={data.destinations} current={data.mainDestination} />
              {/* Which pages list it is its Type (Settings → Type & payment) since 21 Dec 2026; the
                  Attractions page's rows are picked on the destination's Attractions page tab. */}
              <p className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">
                Listed on each ticked destination&apos;s {data.pages?.includes("tours") && data.pages?.includes("things") ? "Tours and Things to do pages" : data.pages?.includes("things") ? "Things to do page" : "Tours page"}, as its Type (above) says. To put it on a destination&apos;s Attractions page, add it there: Admin → Destinations → Attractions page.
              </p>
              {data.pages?.includes("tours") ? (
                <ThemePicker path={["themes"]} kind="tours" label="Themes on the Tours page" themes={themes.tours} hint="The filter chips it shows under on the Tours page and its theme pages (such as …/family-tours/). From the tour themes on Admin → Themes." />
              ) : null}
              {data.pages?.includes("things") ? (
                <ThemePicker path={["thingsThemes"]} kind="experiences" label="Themes on the Things to do page" themes={themes.experiences} hint="The filter chips it shows under on the Things to do page. From the experience themes on Admin → Themes." />
              ) : null}
              <Choices
                path={["labels"]}
                label="Labels"
                options={labels.map((l) => ({ value: l.id, label: l.badge ? `${l.name} (badge)` : l.name }))}
                hint="A destination's “Top tours” and “Top things to do” show the ones with the label they chose. The first label with its badge on is the ribbon by the title and on the cards. Labels are made on Admin → Labels."
              />
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show for this page.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
              <SharePhotoField path={["seo", "image"]} fallback="it uses the first gallery photo" />
            </EditorSectionCard>

            <EditorSectionCard id="taxi-links" title="Our Taxi Service" text="The row of taxi links just above the footer. Its title and links are the same on every page: Admin → Site settings → Our Taxi Service.">
              <Toggle path={["taxiLinks"]} label="Show “Our Taxi Service” at the bottom of this page" fallback={data.type === "tour"} />
            </EditorSectionCard>

            <EditorSectionCard id="card" title="Card" text="Its card on /tours/, the home page, destinations and in suggestions. Photos, title, length, price, rating and summary come from the Page content tab; these are the card's own.">
              <IncludeIconPicker path={["card", "includes"]} label="Icons on the card" hint="Short words with icons under the card's title (Hotel, Breakfast…). Click an icon to show it; click again to remove it." />
              <Text path={["card", "route"]} label="Route" optional wide maxLength={200} placeholder="Shillong (1N) Cherrapunji (1N)" hint="On the big cards of the package list pages (/meghalaya-tour-packages/ …)." />
            </EditorSectionCard>

            <EditorSectionCard id="enquiry" title="Enquiry form" text="The form that opens from “Send query” and the enquiry buttons.">
              <Text path={["enquiry", "formTitle"]} label="Form title" wide optional placeholder="Send Enquiry" />
            </EditorSectionCard>
          </>
        )}
      </ContentEditor>
    </LinkPagesProvider>
  );
}

/** How customers pay online (client decisions, 18 Dec 2026): in full, or an advance of a percentage set here. */
function PaymentFields() {
  const { data } = useEditor();
  const mode = getAt(data, ["payment", "mode"]);
  return (
    <>
      <Select
        path={["payment", "mode"]}
        label="How customers pay"
        options={[
          { value: "full", label: "Pay in full online" },
          { value: "advance", label: "Pay an advance online, the rest before the trip" },
        ]}
        wide
      />
      {mode === "advance" ? (
        <NumberField path={["payment", "percent"]} label="Advance" min={1} hint="Percent of the total paid online, from 1 to 99, e.g. 30." />
      ) : null}
    </>
  );
}

/** The line under a package's name on its bar: how it's priced and from how much, "Price per cab · from ₹3,500". */
function packageNote(p: Partial<UnifiedTour["packages"][number]>): string {
  const prices = (p.priceOptions ?? []).map((o) => o.price).filter((n) => Number.isFinite(n) && n > 0);
  const how = PRICING_LABELS[p.pricingMode ?? "group"];
  return prices.length ? `${how} · from ₹${Math.min(...prices).toLocaleString("en-IN")}` : `${how} · no price yet`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Which "N people" price tiles a per-person package's Group size step shows: tick the numbers
 * (up to its most travellers, at most 8). Nothing saved = the standard 1, 2, 3 and 4.
 */
function PeopleTilesField({ path, maxPath }: { path: Path; maxPath: Path }) {
  const { data, set, disabled } = useEditor();
  const own = getAt(data, path) as number[] | undefined;
  const ticked = own ?? DEFAULT_PEOPLE_TILES;
  const maxRaw = Number(getAt(data, maxPath));
  const max = Number.isFinite(maxRaw) && maxRaw >= 1 ? maxRaw : PER_UNIT_MAX;
  const choices = Array.from({ length: Math.min(max, 12) }, (_, i) => i + 1);
  const toggle = (n: number) => {
    const next = ticked.includes(n) ? ticked.filter((x) => x !== n) : [...ticked, n].sort((a, b) => a - b);
    if (next.length <= 8) set(path, next);
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
      <legend className="mb-1.5 text-[0.9rem] font-medium">Price tiles</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((n) => (
          <label key={n} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-[0.88rem] has-checked:border-ink has-checked:bg-ink has-checked:text-fog">
            <input type="checkbox" className="sr-only" checked={ticked.includes(n)} disabled={disabled} onChange={() => toggle(n)} />
            {n} {n === 1 ? "person" : "people"}
          </label>
        ))}
      </div>
      <p className="text-[0.82rem] text-moss">
        The tiles under the counter, each showing the price for that many people. Tick up to 8; untick all for no tiles.
        {own ? (
          <>
            {" "}
            <button type="button" disabled={disabled} onClick={() => set(path, undefined)} className="cursor-pointer font-medium text-river underline underline-offset-4">
              Back to the standard 1–4
            </button>
          </>
        ) : " Now: the standard 1–4."}
      </p>
    </fieldset>
  );
}

/** A package in Packages & prices: its name, card text, booking mode and prices. */
function PackageFields({ path }: { path: Path }) {
  const { data } = useEditor();
  const perPerson = getAt(data, [...path, "pricingMode"]) === "per-unit";
  const bySize = getAt(data, [...path, "pricingMode"]) === "per-person-by-size";
  const perCab = getAt(data, [...path, "pricingMode"]) === "per-cab";
  const ownChildPrice = bySize && getAt(data, [...path, "childPricing"]) === "own";
  const showGroupSize = getAt(data, [...path, "askGroupSize"]) !== false;
  return (
    <>
      <Text path={[...path, "name"]} label="Package name" wide hint="e.g. “Standard”, “Deluxe”, “Private car & 4★ hotels”." />
      <Text path={[...path, "tag"]} label="Ribbon" optional hint="e.g. “Most popular”, “30% off”." />
      <Text path={[...path, "summary"]} label="Description" optional hint="Shown on this package's card. Say what it includes." />
      <Lines path={[...path, "chips"]} label="Facts shown on the package" rows={3} hint="One per line, e.g. “Free cancellation (24 hours notice)”. The first three show on the package's card." />
      <Select
        path={[...path, "pricingMode"]}
        label="How it's priced"
        wide
        options={Object.entries(PRICING_LABELS).map(([value, label]) => ({ value: value as PricingMode, label }))}
        hint={bySize ? "Add one price row per group size, e.g. “1 person” covers 1 to 1 at ₹1,000; “2 people” covers 2 to 2 at ₹900. Each row's price is per person; the total is price × people." : perCab ? "One price for the whole cab, however many people ride in it. The website works out how many cabs a group needs: with 4 seats, 5 people take 2 cabs. For a Sedan and an SUV, make two packages." : undefined}
      />
      {perCab ? <CabFields path={path} /> : null}
      {bySize ? (
        <Select
          path={[...path, "childPricing"]}
          label="Children pay"
          options={[
            { value: "adult", label: "Same as adults" },
            { value: "free", label: "Nothing (free)" },
            { value: "own", label: "Their own price" },
          ]}
          hint="Children always count towards the group size that picks the price row. “Their own price”: fill in “Child price” on each row."
        />
      ) : null}
      <Toggle
        path={[...path, "askGroupSize"]}
        label="Show “Group size”"
        hint="Step 02 under “Choose your package”: the Travellers counter and the price tiles. Off: it is hidden; the booking form still asks how many travellers (a group-priced package uses its cheapest price)."
      />
      {/* Also the online booking limit, so it shows even while Group size is hidden. */}
      {perPerson ? (
        <NumberField
          path={[...path, "maxTravellers"]}
          label="Most travellers"
          min={1}
          hint="Where the Travellers counter stops, and the most adults (and the most children) online booking takes for this package. Bigger groups are asked to call. Usually 15."
        />
      ) : null}
      {/* The Group size step's own words and tiles (client request, 19 Dec 2026). */}
      {showGroupSize ? (
        <>
          <Text path={[...path, "groupSizeTitle"]} label="Group size heading" optional maxLength={60} placeholder="Group size" hint="Leave empty for “Group size” (shown greyed)." />
          <Text path={[...path, "travellersLabel"]} label="Counter label" optional maxLength={30} placeholder="Travellers" hint="The word beside the + / − buttons. Leave empty for “Travellers”." />
          {perPerson ? <PeopleTilesField path={[...path, "peopleTiles"]} maxPath={[...path, "maxTravellers"]} /> : null}
        </>
      ) : null}
      {perCab ? null : (
      <List
        path={[...path, "priceOptions"]}
        label="Prices"
        hint={bySize ? "One row per group size; the ranges must not overlap. Prices are per person, in rupees. The last row is the biggest group (adults and children together) that can book online." : perPerson ? "Prices in rupees. One row, or one for adults and one for children." : "One row per group size; the ranges must not overlap. Each price is the total for the group, in rupees. The last row is the biggest group (adults and children together) that can book online."}
        make={newPriceOption}
        min={1}
        addLabel="Add price"
        title={(o: { label: string; price: number }) => `₹${Number.isFinite(o.price) ? o.price.toLocaleString("en-IN") : "?"} · ${o.label || "New price"}`}
      >
        {(p) => (
          <>
            <Text path={[...p, "label"]} label="Label" hint="e.g. “Person”, “2 people”, “Adult”." wide />
            <NumberField path={[...p, "guests", "min"]} label="Covers at least (people)" min={1} />
            <NumberField path={[...p, "guests", "max"]} label="Covers at most (people)" min={1} />
            <NumberField path={[...p, "price"]} label={bySize ? "Price per person" : "Price"} prefix="₹" min={0} hint={bySize ? "What each person pays in a group of this size. Enter 0 to show “Price on request”." : "Enter 0 to show “Price on request”."} />
            {ownChildPrice ? <NumberField path={[...p, "childPrice"]} label="Child price" prefix="₹" optional min={0} hint="What each child pays in a group of this size. Empty: the adult price." /> : null}
            <NumberField path={[...p, "compareAt"]} label="Was price" prefix="₹" optional min={0} hint="Optional, shown struck through." />
            {perPerson ? (
              <Select
                path={[...p, "who"]}
                label="Price for"
                optional
                options={[
                  { value: "adult", label: "Adult" },
                  { value: "child", label: "Child" },
                ]}
                hint="What the booking form's Adults and Children boxes charge. None: worked out from the name; no child price = children pay the adult price."
              />
            ) : null}
          </>
        )}
      </List>
      )}
    </>
  );
}

/** A "Price per cab" package's boxes (24 Dec 2026), in place of the price rows; its one row is the cab's price. */
function CabFields({ path }: { path: Path }) {
  const cab = [...path, "cab"];
  const row = [...path, "priceOptions", 0];
  return (
    <>
      <NumberField path={[...row, "price"]} label="Price per cab" prefix="₹" min={0} hint="For the whole cab. Enter 0 to show “Price on request”." />
      <NumberField path={[...row, "compareAt"]} label="Was price per cab" prefix="₹" optional min={0} hint="Optional, shown struck through." />
      <NumberField path={[...cab, "seats"]} label="People in one cab" optional min={1} hint="The most one cab takes, children too, without the driver, e.g. 4 for a Sedan, 6 for an SUV." />
      <NumberField path={[...cab, "max"]} label="Most cabs in one booking" optional min={1} hint={`Empty = ${CABS_DEFAULT_MAX}. 1 = one cab only. Bigger groups are asked to send an enquiry.`} />
      <Text path={[...cab, "models"]} label="Cab models" optional wide maxLength={120} hint="e.g. “Swift Dzire, Etios or similar”. Shown on the package's card." />
      <Optional path={[...cab, "photo"]} label="Has a cab photo" make={newImage}>
        <ImageFields path={[...cab, "photo"]} />
      </Optional>
    </>
  );
}

/** One package's day plan, in the Itinerary section. */
function ItineraryFields({ path, attractions }: { path: Path; attractions: readonly AttractionChoice[] }) {
  return (
    <>
      <CopyDayPlan path={path} />
      <List
        path={[...path, "itinerary"]}
        label="Day plan"
        hint="Click a day to open or close it."
        make={newDay}
        min={1}
        addLabel="Add day"
        title={(d: { title: string }, i) => d.title || `Day ${i + 1}`}
        heading={{ noun: "Day", note: (d) => plural((d as Partial<ItineraryDay>).stops?.length ?? 0, "stop", "stops") }}
      >
        {(dp) => (
          <>
            <Text path={[...dp, "title"]} label="Day heading" wide />
            <List path={[...dp, "stops"]} label="Stops" make={newStop} min={1} addLabel="Add stop" title={(s: { title: string; time?: string }) => `${s.time ? `${s.time} · ` : ""}${s.title || "New stop"}`}>
              {(sp) => (
                <>
                  <Text path={[...sp, "title"]} label="Stop" wide />
                  <Select
                    path={[...sp, "kind"]}
                    label="Kind"
                    options={[
                      { value: "start", label: "Start" },
                      { value: "visit", label: "Visit" },
                      { value: "transfer", label: "Drive / transfer" },
                      { value: "meal", label: "Meal" },
                      { value: "stay", label: "Overnight stay" },
                      { value: "end", label: "End" },
                    ]}
                  />
                  <Text path={[...sp, "time"]} label="Time" optional hint="e.g. 09:00" />
                  <Text path={[...sp, "duration"]} label="How long" optional hint="e.g. “1 hour”." />
                  <Lines path={[...sp, "tags"]} label="Tags" rows={2} hint="e.g. “Guided”, “Photo stop”." />
                  <LongText path={[...sp, "text"]} label="Details" optional rows={3} />
                  <Optional path={[...sp, "image"]} label="Has a photo" make={newImage}>
                    <ImageFields path={[...sp, "image"]} />
                  </Optional>
                </>
              )}
            </List>
            <AttractionPicker path={[...dp, "attractions"]} attractions={attractions} kind="tour" />
          </>
        )}
      </List>
    </>
  );
}

/** One package's stays, in the Stays section. */
function StaysFields({ path, hotels }: { path: Path; hotels: readonly HotelChoice[] }) {
  return (
    <List
      path={[...path, "hotels"]}
      label="Stays"
      make={newHotel}
      addLabel="Add stay"
      title={(h: { name: string; place: string; hotels?: string[]; similar?: boolean; nights?: number }) =>
        [h.place, stayTitle(h, hotels), h.nights ? `${h.nights} night${h.nights === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "New stay"
      }
    >
      {(hp) => <StayFields path={hp} hotels={hotels} />}
    </List>
  );
}

/**
 * "Copy day plan from" (client decision, 18 Dec 2026): replaces this package's days with a copy
 * of another package's, so a plan shared by Standard, Deluxe and Premium is typed once. Asks first
 * when this package already has a plan.
 */
function CopyDayPlan({ path }: { path: Path }) {
  const { data, set, disabled } = useEditor();
  const confirm = useConfirm();
  const [from, setFrom] = useState("");
  const index = Number(path[path.length - 1]);
  const packages = (getAt(data, ["packages"]) as { id: string; name: string; itinerary: ItineraryDay[] }[] | undefined) ?? [];
  const others = packages.map((p, i) => ({ p, i })).filter(({ i, p }) => i !== index && p.itinerary.some((d) => d.title.trim() || d.stops.some((s) => s.title.trim())));
  if (!others.length || disabled) return null;
  const current = (getAt(data, [...path, "itinerary"]) as ItineraryDay[] | undefined) ?? [];
  const hasPlan = current.some((d) => d.title.trim() || d.stops.some((s) => s.title.trim()));

  const copy = async () => {
    const source = others.find(({ i }) => String(i) === from);
    if (!source) return;
    if (hasPlan && !(await confirm({ title: "Replace this package's day plan?", text: `${current.length === 1 ? "Its 1 day is" : `Its ${current.length} days are`} replaced by a copy of “${source.p.name || `Package ${source.i + 1}`}”.`, confirmLabel: "Replace" }))) return;
    set([...path, "itinerary"], structuredClone(source.p.itinerary));
    setFrom("");
  };

  return (
    <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
      <label className="flex flex-col gap-1.5 text-[0.9rem] font-medium">
        Copy day plan from
        <select value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass(false)} h-10 min-w-56 px-3 font-normal`}>
          <option value="">Choose a package…</option>
          {others.map(({ p, i }) => (
            <option key={p.id} value={String(i)}>
              {p.name || `Package ${i + 1}`} ({p.itinerary.length} day{p.itinerary.length === 1 ? "" : "s"})
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={!from} onClick={copy} className={`${secondaryButton} h-10 px-4 text-[0.9rem] disabled:opacity-50`}>
        Copy
      </button>
    </div>
  );
}

/** A stay's hotels in its list row: the picked ones' names, else the older typed name. */
function stayTitle(h: { name: string; hotels?: string[]; similar?: boolean }, hotels: readonly HotelChoice[]): string {
  if (!h.hotels?.length) return h.name;
  return `${h.hotels.map((slug) => hotels.find((o) => o.slug === slug)?.name ?? slug).join(", ")}${h.similar ? " or similar" : ""}`;
}

/** One stay of a package: its town, the hotels picked from Admin → Hotels, "or similar" and the nights. */
function StayFields({ path, hotels }: { path: Path; hotels: readonly HotelChoice[] }) {
  const { data } = useEditor();
  const stay = (getAt(data, path) ?? {}) as { place?: string; name?: string; hotels?: string[] };
  const typed = !stay.hotels?.length && stay.name?.trim() ? stay.name.trim() : "";
  return (
    <>
      <Text path={[...path, "place"]} label="Town" placeholder="Shillong" />
      <NumberField path={[...path, "nights"]} label="Nights" optional min={1} />
      <HotelPicker path={[...path, "hotels"]} place={stay.place ?? ""} hotels={hotels} />
      {typed ? (
        <p className="rounded-lg bg-fog/70 px-3 py-2 text-[0.85rem] text-moss sm:col-span-2">
          Typed before the hotel list: <span className="text-ink">{typed}</span>. The page shows this until hotels are picked above.
        </p>
      ) : null}
      <Toggle path={[...path, "similar"]} label="“or similar”" hint="On: the page adds “or similar” after the hotels." />
    </>
  );
}
