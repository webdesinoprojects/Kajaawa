"use client";

/**
 * The experience edit form: every part of an experience page, in sections. The
 * shared frame (action bar, save / publish, section menu, error list, leave
 * warning) is ContentEditor; this file only lays out the experience's fields.
 * People with view access only see it read-only.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { experienceSchema, FACT_ICONS, type Experience } from "@/content/experiences/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { ImageFields, Lines, List, LongText, NumberField, Optional, Row, Select, Text, Toggle, type Path } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "../../experiences-admin.schema";
import type { AdminExperience } from "../../experiences-admin.types";
import { blankExperience, newDay, newHotel, newImage, newPackage, newPriceOption, newReview, newStop } from "./blanks";

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["title", "slug", "location", "duration", "badge", "categories", "summary"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "photos", title: "Photos", roots: ["gallery"] },
  { id: "facts", title: "Key facts", roots: ["facts"] },
  { id: "overview", title: "Overview", roots: ["highlights", "description"] },
  { id: "included", title: "What’s included", roots: ["includes", "excludes", "notSuitableFor"] },
  { id: "know", title: "Good to know", roots: ["importantInfo", "meetingPoint"] },
  { id: "packages", title: "Packages and prices", roots: ["packages"] },
  { id: "reviews", title: "Rating and reviews", roots: ["rating", "reviews"] },
  { id: "faqs", title: "FAQs", roots: ["faqs"] },
  { id: "links", title: "Related and links", roots: ["related", "tagGroups"] },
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
};

const EXPERIENCE_NAMES: Record<string, string> = {
  title: "Title", slug: "Address", seo: "Search engines", location: "Place", name: "Name", region: "Region", href: "Link",
  duration: "Duration", type: "Length", label: "Label", summary: "Summary", badge: "Badge", categories: "Categories",
  gallery: "Photo", src: "Photo address", alt: "Description", facts: "Key fact", icon: "Icon", text: "Text",
  highlights: "Highlights", description: "Description", includes: "Included", excludes: "Not included", notSuitableFor: "Not suitable for",
  importantInfo: "Good-to-know group", items: "Notes", meetingPoint: "Meeting point",
  packages: "Package", chips: "Facts", pricingMode: "Pricing", priceOptions: "Price", guests: "People", min: "at least", max: "at most",
  price: "Price", compareAt: "Was price", itinerary: "Day", stops: "Stop", time: "Time", kind: "Kind", tags: "Tags",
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
}: {
  /** null = adding a new experience. */
  initial: AdminExperience | null;
  canEdit: boolean;
  otherExperiences: { slug: string; title: string }[];
}) {
  return (
    <ContentEditor<Experience>
      bodyKey="experience"
      api={`${ADMIN_API}/experiences/`}
      adminPath={ADMIN_PATHS.experiences}
      publicPath={(slug) => `/experiences/${slug}/`}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.experience }}
      blank={blankExperience}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={EXPERIENCE_NAMES}
    >
      {({ data, isNew }) => (
        <>
      <EditorSectionCard id="basics" title="Basics">
        <Text path={["title"]} label="Title" wide />
        {isNew ? (
          <Text path={["slug"]} label="Address" wide hint="The end of the page address: /experiences/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
        ) : (
          <p className="text-[0.9rem] text-moss sm:col-span-2">
            Address: <span className="font-mono text-ink">/experiences/{data.slug}/</span> (fixed)
          </p>
        )}
        <Text path={["location", "name"]} label="Place" hint="Shown under the title, e.g. “Shillong”." />
        <Text path={["location", "region"]} label="Region" hint="e.g. “Meghalaya”. Links to its destination page when there is one." />
        <Text path={["location", "href"]} label="Place link" optional hint="Optional page for the place." />
        <Text path={["badge"]} label="Badge" optional hint="Small ribbon by the title, e.g. “Top rated”." />
        <Select
          path={["duration", "type"]}
          label="Length"
          options={[
            { value: "hourly", label: "A few hours" },
            { value: "day", label: "One day" },
            { value: "multi", label: "Several days" },
          ]}
        />
        <Text path={["duration", "label"]} label="Duration text" hint="e.g. “3 days, 2 nights”." />
        <Lines path={["categories"]} label="Categories" rows={3} />
        <LongText path={["summary"]} label="Summary" rows={3} hint="One or two sentences at the top of the page." />
      </EditorSectionCard>

      <EditorSectionCard id="seo" title="Search engines" text="What Google shows for this page.">
        <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
        <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
      </EditorSectionCard>

      <EditorSectionCard id="photos" title="Photos" text="The first photo is the cover and the card image.">
        <List path={["gallery"]} label="Photos" make={newImage} min={1} addLabel="Add photo" title={(p: { alt: string; src: string }) => p.alt || p.src || "New photo"}>
          {(p) => <ImageFields path={p} />}
        </List>
      </EditorSectionCard>

      <EditorSectionCard id="facts" title="Key facts" text="The row of icons under the photos.">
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
              <Text path={[...p, "title"]} label="Title" />
              <Text path={[...p, "text"]} label="Text" wide />
            </>
          )}
        </List>
      </EditorSectionCard>

      <EditorSectionCard id="overview" title="Overview">
        <Lines path={["highlights"]} label="Highlights" rows={5} />
        <Lines path={["description"]} label="Description" paragraphs rows={8} />
      </EditorSectionCard>

      <EditorSectionCard id="included" title="What’s included">
        <Lines path={["includes"]} label="Included" rows={5} />
        <Lines path={["excludes"]} label="Not included" rows={4} />
        <Lines path={["notSuitableFor"]} label="Not suitable for" rows={3} />
      </EditorSectionCard>

      <EditorSectionCard id="know" title="Good to know">
        <List
          path={["importantInfo"]}
          label="Groups of notes"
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
        <Optional path={["meetingPoint"]} label="Has a meeting point" make={() => ({ title: "", text: "" })}>
          <Text path={["meetingPoint", "title"]} label="Heading" wide />
          <LongText path={["meetingPoint", "text"]} label="Where to meet" rows={3} />
        </Optional>
      </EditorSectionCard>

      <EditorSectionCard id="packages" title="Packages and prices" text="What visitors choose from. Each package has its own prices, day plan and stays.">
        <List path={["packages"]} label="Packages" make={newPackage} min={1} addLabel="Add package" title={(k: { name: string }) => k.name || "New package"}>
          {(p) => <PackageFields path={p} />}
        </List>
      </EditorSectionCard>

      <EditorSectionCard id="reviews" title="Rating and reviews">
        <Row>
          <NumberField path={["rating", "average"]} label="Average rating" step={0.1} hint="0 to 5, e.g. 4.8." />
          <NumberField path={["rating", "count"]} label="Number of ratings" />
        </Row>
        <List path={["rating", "breakdown"]} label="Scores by topic" make={() => ({ label: "", score: 5 })} addLabel="Add score" title={(b: { label: string; score: number }) => `${b.label || "New score"} · ${b.score}`}>
          {(p) => (
            <>
              <Text path={[...p, "label"]} label="Topic" />
              <NumberField path={[...p, "score"]} label="Score" step={0.1} hint="0 to 5." />
            </>
          )}
        </List>
        <List path={["reviews"]} label="Reviews" make={newReview} addLabel="Add review" title={(r: { name: string; rating: number }) => `${r.name || "New review"} · ${r.rating}★`}>
          {(p) => (
            <>
              <Text path={[...p, "name"]} label="Name" />
              <Text path={[...p, "country"]} label="Country" optional />
              <Text path={[...p, "date"]} label="Date" hint="YYYY-MM-DD" />
              <NumberField path={[...p, "rating"]} label="Stars" hint="1 to 5." />
              <Text path={[...p, "packageName"]} label="Package booked" optional wide />
              <LongText path={[...p, "text"]} label="Review" rows={4} />
              <Optional path={[...p, "reply"]} label="Has a reply from us" make={() => ({ date: new Date().toISOString().slice(0, 10), text: "" })}>
                <Text path={[...p, "reply", "date"]} label="Reply date" hint="YYYY-MM-DD" />
                <LongText path={[...p, "reply", "text"]} label="Reply" rows={3} />
              </Optional>
            </>
          )}
        </List>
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

      <EditorSectionCard id="links" title="Related and links">
        <Lines
          path={["related"]}
          label="“You might also like”"
          rows={3}
          hint={`Addresses of other experiences. ${otherExperiences.length ? `Available: ${otherExperiences.map((e) => e.slug).join(", ")}.` : ""} Drafts are skipped on the website.`}
        />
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
                    <Text path={[...lp, "href"]} label="Address" hint="e.g. /shillong-tourism/" />
                  </>
                )}
              </List>
            </>
          )}
        </List>
      </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}

function PackageFields({ path }: { path: Path }) {
  return (
    <>
      <Text path={[...path, "name"]} label="Package name" wide />
      <Text path={[...path, "tag"]} label="Ribbon" optional hint="e.g. “Most popular”, “30% off”." />
      <Text path={[...path, "summary"]} label="One-line summary" optional />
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
            <NumberField path={[...p, "guests", "min"]} label="Covers at least (people)" />
            <NumberField path={[...p, "guests", "max"]} label="Covers at most (people)" />
            <NumberField path={[...p, "price"]} label="Price" prefix="₹" />
            <NumberField path={[...p, "compareAt"]} label="Was price" prefix="₹" optional hint="Optional, shown struck through." />
          </>
        )}
      </List>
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
          </>
        )}
      </List>
      <List path={[...path, "hotels"]} label="Stays" make={newHotel} addLabel="Add stay" title={(h: { name: string; place: string }) => [h.place, h.name].filter(Boolean).join(" · ") || "New stay"}>
        {(hp) => (
          <>
            <Text path={[...hp, "place"]} label="Town" />
            <Text path={[...hp, "name"]} label="Hotel" hint="e.g. “Hotel Polo Tower or similar”." />
            <NumberField path={[...hp, "stars"]} label="Stars" optional hint="1 to 5." />
            <NumberField path={[...hp, "nights"]} label="Nights" optional />
            <Optional path={[...hp, "image"]} label="Has a cover photo" make={newImage}>
              <ImageFields path={[...hp, "image"]} />
            </Optional>
            <List path={[...hp, "images"]} label="More photos" make={newImage} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
              {(ip) => <ImageFields path={ip} />}
            </List>
          </>
        )}
      </List>
    </>
  );
}
