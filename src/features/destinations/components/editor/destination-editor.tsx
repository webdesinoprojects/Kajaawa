"use client";

/**
 * The destination edit form: every part of a destination hub and its own pages
 * (tours, things to do, attractions, each attraction, cabs), in sections. The shared
 * frame (action bar, save / publish, section menu, error list, leave warning) is
 * ContentEditor; this file only lays out the fields.
 *
 * Themes are defined once per destination (Themes section); tours, attractions and
 * cab cards pick theirs from those lists. Tour listings pick their experience page,
 * and cab cards their /cars/ page, from the pages that exist.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { destinationPath } from "@/content/destinations/slugs";
import { destinationSchema, type Destination } from "@/content/destinations/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { Choices, ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Row, Select, Text, Toggle, type Path } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "../../destinations-admin.schema";
import type { AdminDestination } from "../../destinations-admin.types";
import { blankDestination, newAttraction, newCab, newImage, newListing, newReview, newSectionPage, newTheme, newTravelInfo } from "./blanks";

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["name", "slug", "statement"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "hero", title: "Top of the page", roots: ["hero"] },
  { id: "themes", title: "Themes", roots: ["categories", "experienceThemes", "attractionThemes", "cabThemes"] },
  { id: "tours", title: "Tours", roots: ["listings", "interlude"] },
  { id: "attractions", title: "Attractions", roots: ["attractions"] },
  { id: "cabs", title: "Cabs", roots: ["cabs"] },
  { id: "reviews", title: "Reviews", roots: ["reviews"] },
  { id: "info", title: "Travel info", roots: ["info"] },
  { id: "itineraries", title: "Itineraries", roots: ["itineraries"] },
  { id: "know", title: "Good to know", roots: ["quickFacts", "facts", "why"] },
  { id: "faqs", title: "FAQs", roots: ["faqs", "callback"] },
  { id: "pages", title: "Section pages", roots: ["thingsToDo", "attractionsPage"] },
  { id: "guides", title: "Guides", roots: ["guides"] },
  { id: "links", title: "Nearby and links", roots: ["nearby", "tagGroups"] },
];

const NAMES: Record<string, string> = {
  statement: "Must-visit line", hero: "Top of the page", tagline: "Tagline", intro: "Intro", place: "Place", video: "Film", poster: "Film poster",
  categories: "Tour themes", experienceThemes: "Experience themes", attractionThemes: "Attraction themes", cabThemes: "Cab themes", id: "Id",
  listings: "Tour", experience: "Experience page", days: "Days", durationLabel: "Duration text", route: "Route", average: "Average",
  count: "Number of ratings", price: "Price", from: "From", compareAt: "Was price", unit: "Price per", badge: "Badge", rank: "Order",
  interlude: "Box between tours", cta: "Button text", attractions: "Attraction", stops: "Stops", details: "Page details", about: "About",
  themes: "Themes", cabs: "Cab card", fare: "Fare", tour: "Tour taken", info: "Travel info", bestTime: "Best time", seasons: "Season",
  months: "Month", verdict: "Verdict", reach: "Getting there", mode: "Way", weather: "Weather", note: "Note", month: "Month", high: "High",
  low: "Low", rain: "Rain", itineraries: "Itinerary", plan: "Day", places: "Places", quickFacts: "Quick fact", value: "Value",
  facts: "Good-to-know fact", why: "Reason", callback: "Callback box", thingsToDo: "Things to do page", attractionsPage: "Attractions page",
  cover: "Cover photo", guides: "Guide", tag: "Tag", minutes: "Minutes", excerpt: "Excerpt", nearby: "Nearby place",
};

const check = (data: Destination) => {
  const parsed = destinationSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

type Option = { value: string; label: string };
const themeOptions = (list: { id: string; label: string }[] | undefined): Option[] =>
  (list ?? []).filter((t) => t.id).map((t) => ({ value: t.id, label: t.label || t.id }));

export function DestinationEditor({
  initial,
  canEdit,
  experiences,
  cabPages,
}: {
  /** null = adding a new destination. */
  initial: AdminDestination | null;
  canEdit: boolean;
  /** Every experience (drafts too) a tour listing can open. */
  experiences: Option[];
  /** Every /cars/ page a cab card can open. */
  cabPages: Option[];
}) {
  return (
    <ContentEditor<Destination>
      bodyKey="destination"
      api={`${ADMIN_API}/destinations/`}
      adminPath={ADMIN_PATHS.destinations}
      publicPath={destinationPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.destination }}
      blank={blankDestination}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {({ data, isNew }) => {
        const tourThemes = themeOptions(data.categories);
        const experienceThemes = themeOptions(data.experienceThemes);
        const attractionThemes = themeOptions(data.attractionThemes);
        const cabThemes = themeOptions(data.cabThemes);
        return (
          <>
            <EditorSectionCard id="basics" title="Basics">
              <Text path={["name"]} label="Name" wide hint="e.g. “Meghalaya”. Shown huge at the top and in menus." />
              {isNew ? (
                <Text path={["slug"]} label="Address" wide hint="The end of the page address: /destinations/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">/destinations/{data.slug}/</span> (fixed)
                </p>
              )}
              <LongText path={["statement"]} label="Must-visit line" optional rows={2} hint="The big line on the page. Words in [brackets] get an outlined pill." />
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google shows for the destination's main page.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            </EditorSectionCard>

            <EditorSectionCard id="hero" title="Top of the page" text="The slideshow, tagline and intro at the top of the main page.">
              <Text path={["hero", "tagline"]} label="Tagline" wide />
              <Lines path={["hero", "intro"]} label="Intro" paragraphs rows={6} hint="The first paragraph shows in full; the rest sit behind “Read more”." />
              <List
                path={["hero", "images"]}
                label="Slideshow photos"
                hint="At least 3."
                make={newImage}
                min={3}
                addLabel="Add photo"
                title={(p: { alt: string; src: string; place?: string }) => p.place || p.alt || p.src || "New photo"}
              >
                {(p) => (
                  <>
                    <ImageFields path={p} />
                    <Text path={[...p, "place"]} label="Caption" optional wide hint="e.g. “Umngot River · Dawki”." />
                  </>
                )}
              </List>
              <Optional path={["hero", "video"]} label="Has a background film" make={() => ({ src: "", poster: "" })}>
                <Text path={["hero", "video", "src"]} label="Film address" wide hint="A muted, looping film. The photos stay as the fallback." />
                <PhotoField path={["hero", "video", "poster"]} label="Poster photo" />
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="themes" title="Themes" text="The filter chips on the destination's pages. Tours, attractions and cab cards pick theirs from these lists.">
              <ThemeList path={["categories"]} label="Tour themes" min={1} />
              <ThemeList path={["experienceThemes"]} label="Experience themes (day outings)" />
              <ThemeList path={["attractionThemes"]} label="Attraction themes" />
              <ThemeList path={["cabThemes"]} label="Cab themes" />
            </EditorSectionCard>

            <EditorSectionCard id="tours" title="Tours" text="The tour cards. Each opens an experience page; cards whose experience is a draft are left off the website.">
              <List
                path={["listings"]}
                label="Tours"
                make={newListing}
                min={1}
                addLabel="Add tour"
                title={(l: { title: string; rank: number }) => `${l.title || "New tour"} · order ${Number.isFinite(l.rank) ? l.rank : "?"}`}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Title" wide />
                    <Select path={[...p, "experience"]} label="Opens the experience page" wide options={experiences} />
                    <LongText path={[...p, "summary"]} label="Summary" rows={2} />
                    <NumberField path={[...p, "days"]} label="Days" hint="1 = a day outing (also listed under Things to do)." />
                    <Text path={[...p, "durationLabel"]} label="Duration text" hint="e.g. “3 days, 2 nights”." />
                    <Lines path={[...p, "route"]} label="Route" rows={3} hint="Places covered, in order." />
                    <Row>
                      <NumberField path={[...p, "price", "from"]} label="Price from" prefix="₹" />
                      <NumberField path={[...p, "price", "compareAt"]} label="Was price" prefix="₹" optional hint="Optional, shown struck through." />
                    </Row>
                    <Select
                      path={[...p, "price", "unit"]}
                      label="Price per"
                      options={[
                        { value: "per person", label: "Per person" },
                        { value: "per group", label: "Per group" },
                      ]}
                    />
                    <Text path={[...p, "badge"]} label="Badge" optional hint="e.g. “Bestseller”." />
                    <Row>
                      <NumberField path={[...p, "rating", "average"]} label="Average rating" step={0.1} hint="0 to 5." />
                      <NumberField path={[...p, "rating", "count"]} label="Number of ratings" />
                    </Row>
                    <NumberField path={[...p, "rank"]} label="Order" hint="Lower numbers show first." />
                    <Toggle path={[...p, "popular"]} label="Popular" hint="Marked as popular on the cards." />
                    <Choices path={[...p, "categories"]} label="Tour themes" options={tourThemes} hint="At least one." />
                    <Choices path={[...p, "experienceThemes"]} label="Experience themes" options={experienceThemes} />
                    <List path={[...p, "images"]} label="Photos" hint="The first is the card's cover." make={newImage} min={1} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
                      {(ip) => <ImageFields path={ip} />}
                    </List>
                  </>
                )}
              </List>
              <Text path={["interlude", "title"]} label="Box between the tours: heading" wide />
              <LongText path={["interlude", "text"]} label="Box between the tours: text" rows={2} />
              <Text path={["interlude", "cta"]} label="Box between the tours: button text" />
            </EditorSectionCard>

            <EditorSectionCard id="attractions" title="Attractions" text="Each attraction has its own page at /destinations/<address>/attractions/<its address>/.">
              <List path={["attractions"]} label="Attractions" make={newAttraction} addLabel="Add attraction" title={(a: { name: string; place: string }) => [a.name || "New attraction", a.place].filter(Boolean).join(" · ")}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" />
                    <Text path={[...p, "slug"]} label="Address" hint="Small letters, numbers and dashes. Changing it changes the page's address." />
                    <Text path={[...p, "place"]} label="Place" hint="e.g. “Cherrapunji”." />
                    <LongText path={[...p, "text"]} label="Short text" rows={3} />
                    <ImageFields path={[...p, "image"]} label="Cover photo" />
                    <Lines path={[...p, "stops"]} label="Route stops that reach it" rows={2} hint="Matched against tour routes for “tours that visit it”." />
                    <Choices path={[...p, "categories"]} label="Tour themes" options={tourThemes} />
                    <Choices path={[...p, "themes"]} label="Attraction themes" options={attractionThemes} />
                    <List path={[...p, "images"]} label="More photos" make={newImage} addLabel="Add photo" title={(im: { alt: string; src: string }) => im.alt || im.src || "New photo"}>
                      {(ip) => <ImageFields path={ip} />}
                    </List>
                    <Optional path={[...p, "details"]} label="Has page details (about, timings, entry…)" make={() => ({ about: [] as string[], tips: [] as string[] })}>
                      <Lines path={[...p, "details", "about"]} label="About" paragraphs rows={5} />
                      <Text path={[...p, "details", "timings"]} label="Timings" optional />
                      <Text path={[...p, "details", "entry"]} label="Entry fee" optional />
                      <Text path={[...p, "details", "bestTime"]} label="Best time" optional />
                      <Text path={[...p, "details", "duration"]} label="Time to spend" optional />
                      <Text path={[...p, "details", "fromShillong"]} label="From Shillong" optional />
                      <Lines path={[...p, "details", "tips"]} label="Tips" rows={3} />
                    </Optional>
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="cabs" title="Cabs" text="Cab route cards. Each opens a /cars/ page; its title comes from that page.">
              <List path={["cabs"]} label="Cab cards" make={newCab} addLabel="Add cab card" title={(c: { slug: string }) => cabPages.find((o) => o.value === c.slug)?.label ?? (c.slug || "New cab card")}>
                {(p) => (
                  <>
                    <Select path={[...p, "slug"]} label="Opens the cab page" wide options={cabPages} />
                    <NumberField path={[...p, "fare"]} label="Starting fare" prefix="₹" optional />
                    <Choices path={[...p, "themes"]} label="Cab themes" options={cabThemes} />
                    <ImageFields path={[...p, "image"]} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="reviews" title="Reviews">
              <List path={["reviews"]} label="Reviews" make={newReview} addLabel="Add review" title={(r: { name: string; rating: number }) => `${r.name || "New review"} · ${r.rating}★`}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" />
                    <Text path={[...p, "from"]} label="From" hint="e.g. “Kolkata”." />
                    <Text path={[...p, "date"]} label="Date" hint="YYYY-MM-DD" />
                    <NumberField path={[...p, "rating"]} label="Stars" hint="1 to 5." />
                    <Text path={[...p, "tour"]} label="Tour taken" wide />
                    <LongText path={[...p, "text"]} label="Review" rows={4} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="info" title="Travel info" text="Best time to visit, getting there and the weather table.">
              <Optional path={["info"]} label="Show travel info" make={newTravelInfo}>
                <LongText path={["info", "bestTime", "summary"]} label="Best time: summary" rows={2} />
                <List
                  path={["info", "bestTime", "seasons"]}
                  label="Seasons"
                  min={1}
                  make={() => ({ name: "", months: "", text: "", verdict: "good" as const })}
                  addLabel="Add season"
                  title={(s: { name: string; months: string }) => [s.name || "New season", s.months].filter(Boolean).join(" · ")}
                >
                  {(sp) => (
                    <>
                      <Text path={[...sp, "name"]} label="Season" />
                      <Text path={[...sp, "months"]} label="Months" hint="e.g. “Oct – Apr”." />
                      <Select
                        path={[...sp, "verdict"]}
                        label="Verdict"
                        options={[
                          { value: "best", label: "Best" },
                          { value: "good", label: "Good" },
                          { value: "wet", label: "Wet" },
                        ]}
                      />
                      <LongText path={[...sp, "text"]} label="Text" rows={2} />
                    </>
                  )}
                </List>
                <List
                  path={["info", "reach"]}
                  label="Getting there"
                  min={1}
                  make={() => ({ mode: "road" as const, title: "", text: "" })}
                  addLabel="Add way"
                  title={(r: { title: string; mode: string }) => r.title || r.mode}
                >
                  {(rp) => (
                    <>
                      <Select
                        path={[...rp, "mode"]}
                        label="Way"
                        options={[
                          { value: "air", label: "By air" },
                          { value: "rail", label: "By rail" },
                          { value: "road", label: "By road" },
                        ]}
                      />
                      <Text path={[...rp, "title"]} label="Heading" />
                      <LongText path={[...rp, "text"]} label="Text" rows={2} />
                    </>
                  )}
                </List>
                <LongText path={["info", "weather", "note"]} label="Weather note" rows={2} />
                <List
                  path={["info", "weather", "months"]}
                  label="Weather by month"
                  hint="Twelve months, January first. °C and mm."
                  min={12}
                  make={() => ({ month: "", high: 0, low: 0, rain: 0 })}
                  title={(m: { month: string; high: number; low: number; rain: number }) => `${m.month || "?"} · ${m.low}–${m.high}°C · ${m.rain} mm`}
                >
                  {(mp) => (
                    <>
                      <Text path={[...mp, "month"]} label="Month" />
                      <NumberField path={[...mp, "rain"]} label="Rain (mm)" step={1} />
                      <NumberField path={[...mp, "high"]} label="High (°C)" step={0.1} />
                      <NumberField path={[...mp, "low"]} label="Low (°C)" step={0.1} />
                    </>
                  )}
                </List>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="itineraries" title="Itineraries" text="Day-by-day trip plans (“3 days in Meghalaya”). Not priced.">
              <List
                path={["itineraries"]}
                label="Itineraries"
                make={() => ({ title: "", days: 1, image: newImage(), summary: "", plan: [{ title: "", places: [] as string[] }] })}
                addLabel="Add itinerary"
                title={(it: { title: string }) => it.title || "New itinerary"}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Title" />
                    <NumberField path={[...p, "days"]} label="Days" />
                    <LongText path={[...p, "summary"]} label="Summary" rows={2} />
                    <ImageFields path={[...p, "image"]} />
                    <List path={[...p, "plan"]} label="Days" min={1} make={() => ({ title: "", places: [] as string[] })} addLabel="Add day" title={(d: { title: string }, i) => d.title || `Day ${i + 1}`}>
                      {(dp) => (
                        <>
                          <Text path={[...dp, "title"]} label="Day heading" wide />
                          <Lines path={[...dp, "places"]} label="Places" rows={3} />
                        </>
                      )}
                    </List>
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="know" title="Good to know">
              <List path={["quickFacts"]} label="Quick facts beside the title" make={() => ({ label: "", value: "" })} addLabel="Add quick fact" title={(f: { label: string; value: string }) => [f.label || "New fact", f.value].filter(Boolean).join(": ")}>
                {(p) => (
                  <>
                    <Text path={[...p, "label"]} label="Label" hint="e.g. “Nearest airport”." />
                    <Text path={[...p, "value"]} label="Value" />
                  </>
                )}
              </List>
              <List path={["facts"]} label="Facts with a big figure" make={() => ({ value: "", label: "", text: "" })} addLabel="Add fact" title={(f: { value: string; label: string }) => [f.value, f.label].filter(Boolean).join(" ") || "New fact"}>
                {(p) => (
                  <>
                    <Text path={[...p, "value"]} label="Figure" hint="e.g. “12,000 mm”." />
                    <Text path={[...p, "label"]} label="Label" />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                  </>
                )}
              </List>
              <List path={["why"]} label="Why visit" make={() => ({ title: "", text: "" })} addLabel="Add reason" title={(w: { title: string }) => w.title || "New reason"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="faqs" title="FAQs">
              <FaqList path={["faqs"]} />
              <CallbackFields path={["callback"]} />
            </EditorSectionCard>

            <EditorSectionCard id="pages" title="Section pages" text="Extra text for the Things to do and Attractions pages.">
              <SectionPageFields path={["thingsToDo"]} label="Things to do page" />
              <SectionPageFields path={["attractionsPage"]} label="Attractions page" />
            </EditorSectionCard>

            <EditorSectionCard id="guides" title="Guides" text="Travel guide and blog cards.">
              <List
                path={["guides"]}
                label="Guides"
                make={() => ({ title: "", tag: "", minutes: 5, image: newImage() })}
                addLabel="Add guide"
                title={(g: { title: string }) => g.title || "New guide"}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Title" wide />
                    <Text path={[...p, "tag"]} label="Tag" hint="e.g. “Planning”." />
                    <NumberField path={[...p, "minutes"]} label="Minutes to read" />
                    <LongText path={[...p, "excerpt"]} label="Excerpt" optional rows={2} />
                    <ImageFields path={[...p, "image"]} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="links" title="Nearby and links">
              <List path={["nearby"]} label="Nearby places" make={() => ({ name: "", text: "", image: newImage(), href: "" })} addLabel="Add place" title={(n: { name: string }) => n.name || "New place"}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" />
                    <Text path={[...p, "href"]} label="Link" hint="e.g. /shillong-tourism/" />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                    <ImageFields path={[...p, "image"]} />
                  </>
                )}
              </List>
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
        );
      }}
    </ContentEditor>
  );
}

/** One theme list (id + label). The id is what tours, attractions and cab cards save. */
function ThemeList({ path, label, min = 0 }: { path: Path; label: string; min?: number }) {
  return (
    <List path={path} label={label} make={newTheme} min={min} addLabel="Add theme" title={(t: { id: string; label: string }) => t.label || t.id || "New theme"}>
      {(p) => (
        <>
          <Text path={[...p, "label"]} label="Name" hint="e.g. “Waterfalls”." />
          <Text path={[...p, "id"]} label="Id" hint="Small letters, numbers and dashes, e.g. “waterfalls”. Renaming it unticks it everywhere." />
        </>
      )}
    </List>
  );
}

function FaqList({ path }: { path: Path }) {
  return (
    <List path={path} label="Questions" make={() => ({ question: "", answer: "" })} addLabel="Add question" title={(q: { question: string }) => q.question || "New question"}>
      {(p) => (
        <>
          <Text path={[...p, "question"]} label="Question" wide />
          <LongText path={[...p, "answer"]} label="Answer" rows={3} />
        </>
      )}
    </List>
  );
}

function CallbackFields({ path }: { path: Path }) {
  return (
    <Optional path={path} label="Has a “Couldn't find what you're looking for?” box" make={() => ({ title: "", text: "", cta: "" })}>
      <Text path={[...path, "title"]} label="Heading" wide />
      <LongText path={[...path, "text"]} label="Text" rows={2} />
      <Text path={[...path, "cta"]} label="Button text" />
    </Optional>
  );
}

function SectionPageFields({ path, label }: { path: Path; label: string }) {
  return (
    <Optional path={path} label={`${label}: own intro, cover, FAQs`} make={newSectionPage}>
      <Lines path={[...path, "intro"]} label="Intro" paragraphs rows={4} />
      <Optional path={[...path, "cover"]} label="Has a cover photo" make={newImage}>
        <ImageFields path={[...path, "cover"]} />
      </Optional>
      <FaqList path={[...path, "faqs"]} />
      <CallbackFields path={[...path, "callback"]} />
    </Optional>
  );
}
