"use client";

/**
 * The experience edit form: organized into two tabs ("Page content" in the exact
 * top-to-bottom order of the live /tours/<slug>/ page, and "Settings" for the page
 * address and search-engine metadata).
 *
 * The shared frame (action bar, save / publish, tabs, section menu, error list, leave
 * warning) is ContentEditor; this file only lays out the experience's fields.
 * People with view access only see it read-only.
 */
import { HotelPicker, type HotelChoice } from "@/features/hotels/components/hotel-picker";
import { AttractionPicker, type AttractionChoice } from "@/features/attractions/components/attraction-picker";
import { LinkPagesProvider, PageLinkPicker } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { LISTING_PAGE_LABELS, LISTING_PAGES } from "@/content/destinations/listing-pages";
import { MainDestinationSelect } from "@/features/destinations/components/editor/main-destination-select";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { experienceSchema, FACT_ICONS, type Experience } from "@/content/experiences/schema";
import { experiencePath } from "@/content/experiences/slugs";
import { ContentEditor, EditorSectionCard, EditorSubsection, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { Choices, getAt, ImageFields, Lines, List, LongText, NumberField, Optional, Row, SearchChoices, Select, SharePhotoField, Text, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import type { Label } from "@/content/labels/schema";
import type { ThemeLists } from "@/content/themes/schema";
import { ThemePicker } from "@/features/settings/components/theme-picker";
import { issueFields } from "../../experiences-admin.schema";
import type { AdminExperience } from "../../experiences-admin.types";
import { blankExperience, newDay, newHotel, newImage, newPackage, newPriceOption, newStop } from "./blanks";
import { ReviewsNote, type ReviewsNoteInfo } from "@/features/reviews/components/reviews-note";

const TABS: readonly EditorTab[] = [
  {
    id: "page",
    label: "Page content",
    text: "Sections in the exact top-to-bottom order of the live page.",
    href: experiencePath,
  },
  {
    id: "settings",
    label: "Settings",
    text: "The page address and what search engines show.",
  },
];

const SECTIONS: readonly EditorSection[] = [
  // Page content, top to bottom.
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "categories", "location", "duration"] },
  { tab: "page", id: "photos", title: "Photos", roots: ["gallery"] },
  { tab: "page", id: "facts", title: "Key facts", roots: ["facts"] },
  { tab: "page", id: "overview", title: "Overview", roots: ["summary", "highlights", "description"] },
  { tab: "page", id: "packages", title: "Packages, itinerary & stays", roots: ["packages"] },
  { tab: "page", id: "included", title: "What’s included", roots: ["includes", "excludes"] },
  { tab: "page", id: "know", title: "Good to know", roots: ["meetingPoint", "importantInfo", "notSuitableFor"] },
  { tab: "page", id: "reviews", title: "Rating & reviews", roots: ["rating", "reviews"] },
  { tab: "page", id: "faqs", title: "FAQs", roots: ["faqs"] },
  { tab: "page", id: "links", title: "Related & links", roots: ["related", "tagGroups"] },
  // Settings.
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "where", title: "Where this experience shows", roots: ["destinations", "mainDestination", "pages", "showOn", "themes", "toursThemes", "labels"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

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

const EXPERIENCE_NAMES: Record<string, string> = {
  title: "Title", slug: "Address", seo: "Search engines", location: "Place", name: "Name", region: "Region", href: "Link",
  duration: "Duration", type: "Length", label: "Label", summary: "Summary", labels: "Labels", categories: "Categories", pages: "Show on", showOn: "Show on", destinations: "Destination", mainDestination: "Main destination", themes: "Themes", toursThemes: "Themes on the Tours page",
  gallery: "Photo", src: "Photo address", alt: "Description", facts: "Key fact", icon: "Icon", text: "Text",
  highlights: "Highlights", description: "Description", includes: "Included", excludes: "Not included", heading: "Subheading", notSuitableFor: "Not suitable for",
  importantInfo: "Good-to-know group", items: "Notes", meetingPoint: "Meeting point",
  packages: "Package", chips: "Facts", pricingMode: "Pricing", askGroupSize: "Ask group size", onlineBooking: "Book online",
  priceOptions: "Price", guests: "People", min: "at least", max: "at most",
  price: "Price", compareAt: "Was price", who: "Price for", itinerary: "Day", attractions: "Attractions on this day", stops: "Stop", time: "Time", kind: "Kind", tags: "Tags",
  hotels: "Stay", place: "Town", stars: "Stars", nights: "Nights", image: "Photo", images: "Photo",
  rating: "Rating", average: "Average", count: "Number of ratings", breakdown: "Score", score: "Score",
  reviews: "Review", country: "Country", date: "Date", packageName: "Package booked", reply: "Reply",
  faqs: "FAQ", question: "Question", answer: "Answer", related: "Related", tagGroups: "Link block", links: "Link",
};

const check = (data: Experience) => {
  const parsed = experienceSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function ExperienceEditor({
  initial,
  canEdit,
  otherExperiences,
  labels,
  destinations,
  themes,
  reviews,
  hotels,
  attractions,
  linkPages,
}: {
  /** null = adding a new experience. */
  initial: AdminExperience | null;
  canEdit: boolean;
  otherExperiences: { slug: string; title: string }[];
  /** Every label (Admin → Labels). */
  labels: Label[];
  /** Every destination (drafts too, marked), to tick where the experience shows. */
  destinations: { value: string; label: string }[];
  /** Every theme (Admin → Themes). */
  /** The tour and experience theme lists (Admin → Themes). */
  themes: Pick<ThemeLists, "tours" | "experiences">;
  /** Its reviews in Admin → Reviews, for the note where they used to be typed. */
  reviews: ReviewsNoteInfo;
  /** Every hotel (Admin → Hotels), for the packages' stays. */
  hotels: HotelChoice[];
  /** Every attraction (Admin → Attractions), for the packages' itinerary days. */
  attractions: AttractionChoice[];
  /** Every page a link can open (the link blocks at the bottom), picked by search (17 Dec 2026). */
  linkPages: LinkablePage[];
}) {
  const relatedOptions = otherExperiences.map((e) => ({ value: e.slug, label: e.title || e.slug }));

  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<Experience>
      bodyKey="experience"
      api={`${ADMIN_API}/experiences/`}
      adminPath={ADMIN_PATHS.experiences}
      publicPath={experiencePath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.experience }}
      blank={blankExperience}
      check={check}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={EXPERIENCE_NAMES}
    >
      {({ data, isNew }) => (
        <>
          {/* ------------------------------------------------ Page content */}

          <EditorSectionCard id="hero" title="Top of the page" text="The title, tags, location, and duration shown in the hero. Labels (and the ribbon by the title) are in Settings → Where this experience shows. The star rating next to the place comes from Rating & reviews below.">
            <Text path={["title"]} label="Title" wide />
            <Select
              path={["duration", "type"]}
              label="Length"
              options={[
                { value: "hourly", label: "A few hours" },
                { value: "day", label: "One day" },
                { value: "multi", label: "Several days" },
              ]}
            />
            <Text path={["duration", "label"]} label="Duration text" hint="Shown with the clock icon, e.g. “Full day · 10 hours”." />
            <Text path={["location", "name"]} label="Place" hint="Shown under the title, e.g. “Dawki”." />
            <Text path={["location", "region"]} label="Region" hint="e.g. “Meghalaya”." />
            <Text path={["location", "href"]} label="Place link" optional wide hint="Optional destination or place page path, e.g. /destinations/meghalaya/." />
            <Lines path={["categories"]} label="Category tags" rows={3} hint="Shown as outlined pills above the title, e.g. “Day trips”, “Boat rides”." />
          </EditorSectionCard>

          <EditorSectionCard id="photos" title="Photos" text="The photo gallery under the title. Photo 1 is also the cover and the card image.">
            <List path={["gallery"]} label="Photos" make={newImage} min={1} addLabel="Add photo" title={(p: { alt: string; src: string }) => p.alt || p.src || "New photo"}>
              {(p) => <ImageFields path={p} />}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="facts" title="Key facts" text="The row of icon pills right under the photos.">
            <List
              path={["facts"]}
              label="Facts"
              make={() => ({ icon: "duration" as const, title: "", text: "" })}
              addLabel="Add fact"
              title={(f: { title: string }) => f.title || "New fact"}
            >
              {(p) => (
                <>
                  <Select path={[...p, "icon"]} label="Icon" options={FACT_ICONS.map((i) => ({ value: i, label: FACT_ICON_LABELS[i] }))} />
                  <Text path={[...p, "title"]} label="Label" hint="Short pill text shown under the photos, e.g. “Free cancellation”." />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="overview" title="Overview" text="The “About this experience” section.">
            <LongText path={["summary"]} label="Intro summary" rows={3} hint="Shown bold at the top of Overview, and on destination cards." />
            <Lines path={["highlights"]} label="Highlights" rows={5} hint="Numbered list under the intro summary." />
            <Lines path={["description"]} label="Description" paragraphs rows={8} hint="Longer paragraphs under Highlights (behind “Read more” if long)." />
          </EditorSectionCard>

          <EditorSectionCard id="packages" title="Packages, itinerary & stays" text="What visitors choose from. Each package has its own prices, day plan (Itinerary tab) and stays (Stays tab).">
            <List path={["packages"]} label="Packages" make={newPackage} min={1} addLabel="Add package" title={(k: { name: string }) => k.name || "New package"}>
              {(p) => <PackageFields path={p} hotels={hotels} attractions={attractions} />}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="included" title="What’s included" text="The green “Included” and light “Not included” cards.">
            <Lines path={["includes"]} label="Included" rows={5} />
            <Lines path={["excludes"]} label="Not included" rows={4} />
          </EditorSectionCard>

          <EditorSectionCard id="know" title="Good to know" text="Meeting point, important notes, and who this experience is not suitable for.">
            <Optional path={["meetingPoint"]} label="Has a meeting point" make={() => ({ title: "", text: "" })}>
              <Text path={["meetingPoint", "title"]} label="Heading" wide />
              <LongText path={["meetingPoint", "text"]} label="Where to meet" rows={3} />
            </Optional>
            <List
              path={["importantInfo"]}
              label="Important notes"
              make={() => ({ title: "", items: [] as string[] })}
              addLabel="Add group"
              title={(g: { title: string }) => g.title || "New group"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Heading" wide />
                  <Lines path={[...p, "items"]} label="Notes" />
                </>
              )}
            </List>
            <Lines path={["notSuitableFor"]} label="Not suitable for" rows={3} hint="Shown as pills inside Good to know." />
          </EditorSectionCard>

          <EditorSectionCard id="reviews" title="Rating & reviews" text="The overall rating (also shown in the Hero and on cards). The reviews under it are written once in Admin → Reviews and show here and on the destinations this experience ticks.">
            <Row>
              <NumberField path={["rating", "average"]} label="Average rating" step={0.1} min={0} hint="0 to 5, e.g. 4.8." />
              <NumberField path={["rating", "count"]} label="Number of ratings" min={0} />
            </Row>
            <List path={["rating", "breakdown"]} label="Scores by topic" make={() => ({ label: "", score: 5 })} addLabel="Add score" title={(b: { label: string; score: number }) => `${b.label || "New score"} · ${b.score}`}>
              {(p) => (
                <>
                  <Text path={[...p, "label"]} label="Topic" />
                  <NumberField path={[...p, "score"]} label="Score" step={0.1} min={0} hint="0 to 5." />
                </>
              )}
            </List>
            <ReviewsNote subject="experience" slug={initial?.slug ?? ""} info={reviews} />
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

          <EditorSectionCard id="links" title="Related & links" text="Similar experiences rail and SEO link blocks at the bottom of the page.">
            <Choices path={["related"]} label="You might also like" options={relatedOptions} hint="Other experiences shown in the rail below the FAQ. Drafts are skipped on the website." />
            <List
              path={["tagGroups"]}
              label="Link blocks at the bottom"
              make={() => ({ title: "", links: [{ label: "", href: "" }] })}
              addLabel="Add link block"
              title={(g: { title: string }) => g.title || "New link block"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Heading" wide />
                  <List path={[...p, "links"]} label="Links" make={() => ({ label: "", href: "" })} min={1} addLabel="Add link" title={(l: { label: string }) => l.label || "New link"}>
                    {(lp) => (
                      <>
                        <Text path={[...lp, "label"]} label="Text" />
                        <PageLinkPicker path={[...lp, "href"]} label="Opens" />
                      </>
                    )}
                  </List>
                </>
              )}
            </List>
          </EditorSectionCard>

          {/* ------------------------------------------------ Settings */}

          <EditorSectionCard id="address" title="Page address" text="Where this experience lives on the website.">
            {isNew ? (
              <Text path={["slug"]} label="Address" wide hint="The end of the page address: /tours/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{experiencePath(data.slug)}</span> (fixed)
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard
            id="where"
            title="Where this experience shows"
            text={
              <p>
                Tick the destinations this experience belongs to, choose which of their pages list it, what it&apos;s about (themes), and its labels. Each ticked destination lists it
                by itself, with these themes as its filter chips; the destination only arranges the order.
              </p>
            }
          >
            <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The destinations whose pages list this experience. Type the first letters to find one; draft destinations are marked." />
            <MainDestinationSelect destinations={destinations} ticked={data.destinations} current={data.mainDestination} />
            <Choices
              path={["pages"]}
              label="Show on the destination's"
              options={LISTING_PAGES.map((p) => ({ value: p, label: LISTING_PAGE_LABELS[p] }))}
              hint="Which pages of each ticked destination list this experience: any mix, at least one. On the Attractions page its labels decide the rows (Top experiences, Popular tours). An experience labelled for “Top tours” (Popular) is in that row on the main page either way."
            />
            <ThemePicker
              path={["themes"]}
              kind="experiences"
              themes={themes.experiences}
              hint="The filter chips this experience shows under on the Things to do page. From the experience themes on Admin → Themes."
            />
            {data.pages?.includes("tours") ? (
              <ThemePicker
                path={["toursThemes"]}
                kind="tours"
                label="Themes on the Tours page"
                themes={themes.tours}
                hint="The filter chips this experience shows under on the Tours page, and its theme pages. From the tour themes on Admin → Themes (Family, Honeymoon…)."
              />
            ) : null}
            <Choices
              path={["labels"]}
              label="Labels"
              options={labels.map((l) => ({ value: l.id, label: l.badge ? `${l.name} (badge)` : l.name }))}
              hint="A destination's “Top things to do” shows the experiences with the label it chose. The first label with its badge on is the ribbon by the title and on the cards. Labels are made on Admin → Labels."
            />
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show for this page.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the first gallery photo" />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

function PackageFields({ path, hotels, attractions }: { path: Path; hotels: readonly HotelChoice[]; attractions: readonly AttractionChoice[] }) {
  const perPerson = getAt(useEditor().data, [...path, "pricingMode"]) === "per-unit";
  return (
    <>
      <EditorSubsection title="Package details & pricing" text="Name, ribbons, booking mode, and price brackets.">
        <Text path={[...path, "name"]} label="Package name" wide />
        <Text path={[...path, "tag"]} label="Ribbon" optional hint="e.g. “Most popular”, “30% off”." />
        <Text path={[...path, "summary"]} label="Description" optional hint="Shown on this package's card. Say what it includes." />
        <Lines path={[...path, "chips"]} label="Facts shown on the package" rows={3} hint="e.g. “Free cancellation (24 hours notice)”." />
        <Select
          path={[...path, "pricingMode"]}
          label="How it's priced"
          wide
          options={[
            { value: "group", label: "One price for the whole group, by group size" },
            { value: "per-unit", label: "A price per person or seat type, added up" },
          ]}
        />
        <Toggle path={[...path, "askGroupSize"]} label="Ask how many travellers" hint="Off: the cheapest price is used and no number is asked." />
        <Toggle path={[...path, "onlineBooking"]} label="Book online" hint="On: customers pay online with “Book now”. Off: the button becomes “Send query” and only sends an enquiry (for custom packages you quote by hand)." />
        <List
          path={[...path, "priceOptions"]}
          label="Prices"
          hint="Group pricing: the ranges must not overlap. Prices in rupees."
          make={newPriceOption}
          min={1}
          addLabel="Add price"
          title={(o: { label: string; price: number }) => `₹${Number.isFinite(o.price) ? o.price.toLocaleString("en-IN") : "?"} · ${o.label || "New price"}`}
        >
          {(p) => (
            <>
              <Text path={[...p, "label"]} label="Label" hint="e.g. “2 people”, “Adult”." wide />
              <NumberField path={[...p, "guests", "min"]} label="Covers at least (people)" min={1} />
              <NumberField path={[...p, "guests", "max"]} label="Covers at most (people)" min={1} />
              <NumberField path={[...p, "price"]} label="Price" prefix="₹" min={0} hint="Enter 0 to show “Price on request”." />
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
                  hint="What the booking form's Adults and Children boxes charge. None: worked out from the name (“Adult…”, “Child…”); no child price = children pay the adult price."
                />
              ) : null}
            </>
          )}
        </List>
      </EditorSubsection>

      <EditorSubsection title="Itinerary" text="Shown in the page's Itinerary section when this package is selected.">
        <List path={[...path, "itinerary"]} label="Day plan" make={newDay} min={1} addLabel="Add day" title={(d: { title: string }, i) => d.title || `Day ${i + 1}`}>
          {(dp) => (
            <>
              <Text path={[...dp, "title"]} label="Day heading" wide />
              <List
                path={[...dp, "stops"]}
                label="Stops"
                make={newStop}
                min={1}
                addLabel="Add stop"
                title={(s: { title: string; time?: string }) => `${s.time ? `${s.time} · ` : ""}${s.title || "New stop"}`}
              >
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
              <AttractionPicker path={[...dp, "attractions"]} attractions={attractions} kind="experience" />
            </>
          )}
        </List>
      </EditorSubsection>

      <EditorSubsection title="Stays" text="Shown in the page's Stays section when this package is selected. Each stay picks its hotels from Admin → Hotels, which hold their photos and stars.">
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
      </EditorSubsection>
    </>
  );
}

/** A stay's hotels in its list row: the picked ones' names, else the older typed name. */
function stayTitle(h: { name: string; hotels?: string[]; similar?: boolean }, hotels: readonly HotelChoice[]): string {
  if (!h.hotels?.length) return h.name;
  return `${h.hotels.map((slug) => hotels.find((o) => o.slug === slug)?.name ?? slug).join(", ")}${h.similar ? " or similar" : ""}`;
}

/**
 * One stay of a package (16 Dec 2026): its town, the hotels picked from Admin → Hotels, "or
 * similar" and the nights. A stay saved before then shows its typed name until hotels are picked.
 */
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
