"use client";

/**
 * The destination edit form. One tab per page of the website (the main page, then
 * its Tours, Things to do, Attractions and Cabs pages), and on each tab the sections
 * follow that page from top to bottom, so what the client sees on the site and what
 * they edit line up. Parts the website fills in by itself (the "Top tours" row, the
 * cab row…) still get a small card in their place, saying where they are edited.
 * The shared frame (action bar, save / publish, tabs, section menu, error list, leave
 * warning) is ContentEditor; this file only lays out the fields.
 *
 * Themes are defined on the tab of the page whose filters they are; tours, attractions
 * and cab cards pick theirs from those lists. Tour listings pick their experience
 * page, and cab cards their /cars/ page, from the pages that exist.
 */
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { destinationSchema, type DestinationData as Destination } from "@/content/destinations/schema";
import { ContentEditor, EditorSectionCard, EditorSubsection, useEditorTabs, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { Choices, ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Select, Text, Toggle, describedBy, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";
import { issueFields } from "../../destinations-admin.schema";
import { cabTypeLabel } from "@/content/cabs/types";
import { cabPageTouches } from "@/features/cab-booking/cab-places";
import { isShort } from "../../destination-picks";
import type { AdminDestination, CabPickOption, PickOption } from "../../destinations-admin.types";
import { blankDestination, newAttraction, newImage, newReview, newSectionPage, newTheme, newTravelInfo } from "./blanks";
import { PickList, PlacesField, type Pickable } from "./pickers";

const TABS: readonly EditorTab[] = [
  {
    id: "main",
    label: "Main page",
    text: "In the same order as the destination's main page, top to bottom. Reviews, FAQs, travel information, guides and the parts at the bottom also show on its other pages.",
    href: destinationPath,
  },
  { id: "tours", label: "Tours page", text: "The page with every tour of this destination.", href: (slug) => destinationSectionPath(slug, "tours") },
  { id: "things", label: "Things to do page", text: "Experiences and short tours (a day or less), picked from the Experiences and Tours sections.", href: (slug) => destinationSectionPath(slug, "experiences") },
  { id: "attractions", label: "Attractions page", text: "The places to see, each with its own page.", href: (slug) => destinationSectionPath(slug, "attractions") },
  { id: "cabs", label: "Cabs page", text: "Cab routes in this destination.", href: (slug) => destinationSectionPath(slug, "cabs") },
  { id: "settings", label: "Settings", text: "The page address, the destination's places, and what Google shows." },
];

const SECTIONS: readonly EditorSection[] = [
  // Main page, top to bottom.
  { tab: "main", id: "hero", title: "Top of the page", roots: ["name", "hero", "quickFacts"] },
  { tab: "main", id: "statement", title: "Must-visit section", roots: ["statement", "statementImages", "hero.intro"] },
  { tab: "main", id: "ways", title: "Ways to explore", roots: [] },
  { tab: "main", id: "top-tours", title: "Top tours", roots: [] },
  { tab: "main", id: "places", title: "Places to visit", roots: [] },
  { tab: "main", id: "things-row", title: "Things to do", roots: [] },
  { tab: "main", id: "facts", title: "Good to know", roots: ["facts"] },
  { tab: "main", id: "info", title: "Essential travel information", roots: ["info"] },
  { tab: "main", id: "guides", title: "Travel guides", roots: ["guides"] },
  { tab: "main", id: "cabs-row", title: "Cabs", roots: [] },
  { tab: "main", id: "reviews", title: "Reviews", roots: ["reviews"] },
  { tab: "main", id: "faqs", title: "Questions (FAQs)", roots: ["faqs", "callback"] },
  { tab: "main", id: "nearby", title: "Related destinations", roots: ["nearby"] },
  { tab: "main", id: "why", title: "Why choose us", roots: ["why"] },
  { tab: "main", id: "links", title: "Explore links", roots: ["tagGroups"] },
  // Tours page.
  { tab: "tours", id: "tour-themes", title: "Filters", roots: ["categories"] },
  { tab: "tours", id: "tours", title: "Tours on this page", roots: ["tours"] },
  { tab: "tours", id: "interlude", title: "Box between the tours", roots: ["interlude"] },
  // Things to do page.
  { tab: "things", id: "things-page", title: "Intro, cover and FAQs", roots: ["thingsToDo"] },
  { tab: "things", id: "experience-themes", title: "Filters", roots: ["experienceThemes"] },
  { tab: "things", id: "things-cards", title: "Things to do on this page", roots: ["things"] },
  // Attractions page.
  { tab: "attractions", id: "attractions-page", title: "Intro, cover and FAQs", roots: ["attractionsPage"] },
  { tab: "attractions", id: "attraction-themes", title: "Filters", roots: ["attractionThemes"] },
  { tab: "attractions", id: "attractions", title: "Attractions", roots: ["attractions"] },
  { tab: "attractions", id: "itineraries", title: "Itineraries", roots: ["itineraries"] },
  // Cabs page.
  { tab: "cabs", id: "cab-themes", title: "Filters", roots: [] },
  { tab: "cabs", id: "cabs", title: "Cab cards", roots: [] },
  // Settings.
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "places", title: "This destination's places", roots: ["places"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

const NAMES: Record<string, string> = {
  statement: "Must-visit line", statementImages: "Must-visit photo", hero: "Top of the page", tagline: "Tagline", intro: "Intro text", place: "Place", video: "Film", poster: "Film poster",
  categories: "Tour themes", experienceThemes: "Things to do themes", attractionThemes: "Attraction themes", id: "Id",
  days: "Days", from: "From",
  interlude: "Box between tours", cta: "Button text", attractions: "Attraction", stops: "Stops", details: "Page details", about: "About",
  themes: "Themes", cabs: "Cab card", fare: "Fare", tour: "Tour taken", info: "Travel info", bestTime: "Best time to visit", seasons: "Season",
  months: "Month", verdict: "Verdict", reach: "How to reach", mode: "Way", weather: "Weather", note: "Note", month: "Month", high: "High",
  low: "Low", rain: "Rain", itineraries: "Itinerary", plan: "Day", places: "Places", quickFacts: "Quick fact", value: "Value",
  facts: "Good-to-know fact", why: "Reason", callback: "Callback box", thingsToDo: "Things to do page", attractionsPage: "Attractions page",
  cover: "Cover photo", tours: "Tour", things: "Thing to do", guides: "Guide", tag: "Tag", minutes: "Minutes", excerpt: "Excerpt", nearby: "Related destination",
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
  tours,
  experiences,
  cabPages,
  cabPlaces,
}: {
  /** null = adding a new destination. */
  initial: AdminDestination | null;
  canEdit: boolean;
  /** Every experience (drafts too) a tour listing can open. */
  /** Every tour in the Tours section (drafts too). */
  tours: PickOption[];
  /** Every experience (drafts too). */
  experiences: PickOption[];
  /** Every /cars/ page a cab card can open, with what its card shows. */
  cabPages: CabPickOption[];
  /** Every place the cab price list names. */
  cabPlaces: string[];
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
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
    >
      {({ data, isNew }) => {
        const tourThemes = themeOptions(data.categories);
        const experienceThemes = themeOptions(data.experienceThemes);
        const attractionThemes = themeOptions(data.attractionThemes);
        const popular = data.tours.filter((t) => t.popular).length;
        const places = [data.name, ...data.places];
        const tourOptions: Pickable[] = tours.map((t) => ({ ...t, kind: "tour" }));
        // Things to do: every experience, and the tours that last a day or less.
        const thingOptions: Pickable[] = [...experiences.map((e) => ({ ...e, kind: "experience" as const })), ...tourOptions.filter((t) => isShort(t.days))];
        return (
          <>
            {/* ------------------------------------------------ Main page */}

            <EditorSectionCard id="hero" title="Top of the page" text="The big photos with the name and tagline over them, and the row of quick facts just under them.">
              <Text path={["name"]} label="Name" wide hint="e.g. “Meghalaya”. Shown huge at the top and in menus." />
              <Text path={["hero", "tagline"]} label="Tagline" wide hint="The short line under the name. Also on the destination's card on the Destinations page." />
              <List
                path={["hero", "images"]}
                label="Big photos behind the title"
                hint="They take turns behind the title at the top of this destination's pages, about every 6 seconds. Photo 1 is also the destination's card photo and the picture shown when the page is shared. At least 3."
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
              <List path={["quickFacts"]} label="Quick facts under the photos" make={() => ({ label: "", value: "" })} addLabel="Add quick fact" title={(f: { label: string; value: string }) => [f.label || "New fact", f.value].filter(Boolean).join(": ")}>
                {(p) => (
                  <>
                    <Text path={[...p, "label"]} label="Label" hint="e.g. “Nearest airport”." />
                    <Text path={[...p, "value"]} label="Value" />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="statement" title="Must-visit section" text="“What makes … a must-visit destination?”: the big sentence, the photos around it, and the intro text under it.">
              <LongText path={["statement"]} label="Must-visit line" optional rows={2} hint="Words in [brackets] get an outlined pill." />
              <List
                path={["statementImages"]}
                label="Photos around the line"
                hint="Up to 4. On computers they float around the line, in this order: top left, top right, bottom left, bottom right. On phones they're a row under it."
                make={newImage}
                max={4}
                addLabel="Add photo"
                title={(p: { alt: string; src: string }) => p.alt || p.src || "New photo"}
              >
                {(p) => <ImageFields path={p} />}
              </List>
              <Lines
                path={["hero", "intro"]}
                label="Intro text under the line"
                paragraphs
                rows={6}
                hint="The first paragraph shows in full; the rest sit behind “Read more”. Also the intro on the Tours page, and on the Things to do and Attractions pages unless they have their own."
              />
            </EditorSectionCard>

            <AutoCard id="ways" title="Ways to explore" text="The four big links (tours, things to do, attractions, cabs) and their counts are filled in by the website." />
            <AutoCard id="top-tours" title="Top tours" text={`The tours ticked “Popular” on the Tours page tab (${popular} now).`} tab="tours" button="Edit tours" />
            <AutoCard id="places" title="Places to visit" text={`The attractions from the Attractions page tab (${data.attractions.length} now).`} tab="attractions" button="Edit attractions" />
            <AutoCard id="things-row" title="Things to do" text={`The experiences and short tours picked on the Things to do page tab (${data.things.length} now).`} tab="things" button="Edit things to do" />

            <EditorSectionCard id="facts" title="Good to know" text="The facts with a big figure, on the pale band.">
              <List path={["facts"]} label="Facts" make={() => ({ value: "", label: "", text: "" })} addLabel="Add fact" title={(f: { value: string; label: string }) => [f.value, f.label].filter(Boolean).join(" ") || "New fact"}>
                {(p) => (
                  <>
                    <Text path={[...p, "value"]} label="Figure" hint="e.g. “12,000 mm”." />
                    <Text path={[...p, "label"]} label="Label" />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="info" title="Essential travel information" text="The three tabs on the page: Best time to visit, How to reach and Weather. Also shows on the Tours, Things to do and Attractions pages.">
              <Optional path={["info"]} label="Show travel information" make={newTravelInfo}>
                <EditorSubsection title="1. Best time to visit" text="The first tab. Its month bars come from the weather table in part 3.">
                  <LongText path={["info", "bestTime", "summary"]} label="Summary" rows={2} hint="The large sentence at the top of the tab." />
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
                        <Text path={[...sp, "name"]} label="Season" hint="e.g. “Winter”." />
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
                </EditorSubsection>

                <EditorSubsection title="2. How to reach" text="The second tab: one block per way of getting there.">
                  <List
                    path={["info", "reach"]}
                    label="Ways to get there"
                    min={1}
                    make={() => ({ mode: "road" as const, title: "", text: "" })}
                    addLabel="Add way"
                    title={(r: { title: string; mode: string }) => r.title || REACH_LABEL[r.mode] || r.mode}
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
                        <Text path={[...rp, "title"]} label="Heading" hint="e.g. “Fly into Guwahati”." />
                        <LongText path={[...rp, "text"]} label="Text" rows={2} />
                      </>
                    )}
                  </List>
                </EditorSubsection>

                <EditorSubsection title="3. Weather" text="The third tab: the rain chart and a note under it.">
                  <WeatherTable path={["info", "weather", "months"]} />
                  <LongText path={["info", "weather", "note"]} label="Note under the chart" rows={2} />
                </EditorSubsection>
              </Optional>
            </EditorSectionCard>

            <EditorSectionCard id="guides" title="Travel guides" text="The guide and blog cards (the handbook).">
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

            <AutoCard id="cabs-row" title="Cabs" text={`The cab cards from the Cabs page tab (${cabPages.filter((o) => !o.draft && cabPageTouches(o.places, data.places)).length} now).`} tab="cabs" button="Edit cabs" />

            <EditorSectionCard id="reviews" title="Reviews" text="Also shows on the Tours, Things to do, Attractions and Cabs pages.">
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

            <EditorSectionCard id="faqs" title="Questions (FAQs)" text="Also used on the other pages, unless that page has its own questions.">
              <FaqList path={["faqs"]} />
              <CallbackFields path={["callback"]} />
            </EditorSectionCard>

            <EditorSectionCard id="nearby" title="Related destinations" text="The “Popular related destinations” cards.">
              <List path={["nearby"]} label="Destinations" make={() => ({ name: "", text: "", image: newImage(), href: "" })} addLabel="Add destination" title={(n: { name: string }) => n.name || "New destination"}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" />
                    <Text path={[...p, "href"]} label="Link" hint="e.g. /shillong-tourism/" />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                    <ImageFields path={[...p, "image"]} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="why" title="Why choose us" text="The reasons near the bottom of the page.">
              <List path={["why"]} label="Reasons" make={() => ({ title: "", text: "" })} addLabel="Add reason" title={(w: { title: string }) => w.title || "New reason"}>
                {(p) => (
                  <>
                    <Text path={[...p, "title"]} label="Heading" wide />
                    <LongText path={[...p, "text"]} label="Text" rows={2} />
                  </>
                )}
              </List>
            </EditorSectionCard>

            <EditorSectionCard id="links" title="Explore links" text="The blocks of links at the very bottom.">
              <List
                path={["tagGroups"]}
                label="Link blocks"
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

            {/* ------------------------------------------------ Tours page */}

            <EditorSectionCard id="tour-themes" title="Filters" text="The filter chips above the tour cards. Each tour card ticks its own.">
              <ThemeList path={["categories"]} label="Tour themes" min={1} />
            </EditorSectionCard>

            <EditorSectionCard
              id="tours"
              title="Tours on this page"
              text="Picked from the Tours section: the card's title, photos, duration, price, route and rating come from the tour itself. Here you only choose the order, which are Popular (also in “Top tours” on the main page) and their filter themes."
            >
              <PickList<Destination["tours"][number]>
                path={["tours"]}
                label="Tours"
                noun={{ one: "tour", many: "tours" }}
                options={tourOptions}
                places={places}
                kindOf={() => "tour"}
                make={(o) => ({ slug: o.slug, popular: false, categories: [] })}
              >
                {(p) => (
                  <>
                    <Toggle path={[...p, "popular"]} label="Popular" hint="Shown in “Top tours” on the main page." />
                    <Choices path={[...p, "categories"]} label="Tour themes" options={tourThemes} hint="The filter chips at the top of this tab. A tour with none shows only under “All”." />
                  </>
                )}
              </PickList>
            </EditorSectionCard>

            <EditorSectionCard id="interlude" title="Box between the tours" text="The dark box shown after the first few tour cards.">
              <Text path={["interlude", "title"]} label="Heading" wide />
              <LongText path={["interlude", "text"]} label="Text" rows={2} />
              <Text path={["interlude", "cta"]} label="Button text" />
            </EditorSectionCard>

            {/* ------------------------------------------------ Things to do page */}

            <EditorSectionCard id="things-page" title="Intro, cover and FAQs" text="Without these, the page uses the main page's text and questions.">
              <SectionPageFields path={["thingsToDo"]} label="Things to do page" />
            </EditorSectionCard>

            <EditorSectionCard id="experience-themes" title="Filters" text="The filter chips above the day outing cards.">
              <ThemeList path={["experienceThemes"]} label="Things to do themes" />
            </EditorSectionCard>

            <EditorSectionCard
              id="things-cards"
              title="Things to do on this page"
              text="Picked from the Experiences section, and from the Tours section's tours that last a day or less. The card's details come from the experience or tour itself. Also shown in “Things to do” on the main page."
            >
              <PickList<Destination["things"][number]>
                path={["things"]}
                label="Things to do"
                noun={{ one: "thing to do", many: "things to do" }}
                options={thingOptions}
                places={places}
                kindOf={(t) => t.kind}
                make={(o) => ({ kind: o.kind, slug: o.slug, themes: [] })}
              >
                {(p) => <Choices path={[...p, "themes"]} label="Things to do themes" options={experienceThemes} hint="The filter chips at the top of this tab." />}
              </PickList>
            </EditorSectionCard>

            {/* ------------------------------------------------ Attractions page */}

            <EditorSectionCard id="attractions-page" title="Intro, cover and FAQs" text="Without these, the page uses the main page's text and questions.">
              <SectionPageFields path={["attractionsPage"]} label="Attractions page" />
            </EditorSectionCard>

            <EditorSectionCard id="attraction-themes" title="Filters" text="The filter chips above the attractions.">
              <ThemeList path={["attractionThemes"]} label="Attraction themes" />
            </EditorSectionCard>

            <EditorSectionCard id="attractions" title="Attractions" text="Each attraction has its own page at /destinations/<address>/attractions/<its address>/. They also show in “Places to visit” on the main page.">
              <List path={["attractions"]} label="Attractions" make={newAttraction} addLabel="Add attraction" title={(a: { name: string; place: string }) => [a.name || "New attraction", a.place].filter(Boolean).join(" · ")}>
                {(p) => (
                  <>
                    <Text path={[...p, "name"]} label="Name" />
                    <Text path={[...p, "slug"]} label="Address" hint="Small letters, numbers and dashes. Changing it changes the page's address." />
                    <Text path={[...p, "place"]} label="Place" hint="e.g. “Cherrapunji”." />
                    <LongText path={[...p, "text"]} label="Short text" rows={3} />
                    <ImageFields path={[...p, "image"]} label="Cover photo" />
                    <Lines path={[...p, "stops"]} label="Route stops that reach it" rows={2} hint="Matched against tour routes for “tours that visit it”." />
                    <Choices path={[...p, "themes"]} label="Attraction themes" options={attractionThemes} hint="The filters on this tab." />
                    <Choices path={[...p, "categories"]} label="Tour themes" options={tourThemes} />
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

            <EditorSectionCard id="itineraries" title="Itineraries" text="Day-by-day trip plans (“3 days in Meghalaya”), not priced. Also shown on the Tours and Things to do pages.">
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

            {/* ------------------------------------------------ Cabs page */}

            <AutoCard id="cab-themes" title="Filters" text="The filter chips above the cab cards are the cab types of the cabs shown here (Outstation, Airport transfers…). A cab’s type is set once, on its cab page." />

            <EditorSectionCard
              id="cabs"
              title="Cab cards"
              text={
                <p>
                  Filled in automatically: every published cab page whose trip starts or ends at one of this destination’s places (Settings tab) shows here and in the Cabs row on the main page. Nothing is typed here: the title and photo come from the cab page, the price from Cab fares. To add or change a cab, edit it in Cab pages or Cab fares.
                </p>
              }
            >
              <AutoCabs cabPages={cabPages} places={data.places} />
            </EditorSectionCard>

            {/* ------------------------------------------------ Settings */}

            <EditorSectionCard id="address" title="Page address">
              {isNew ? (
                <Text path={["slug"]} label="Address" wide hint="The end of the page address: /destinations/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">/destinations/{data.slug}/</span> (fixed)
                </p>
              )}
            </EditorSectionCard>

            <EditorSectionCard
              id="places"
              title="This destination's places"
              text="Towns, villages and spots in this destination. Used to suggest tours and things to do (whose name mentions one of them, or the destination's name), and to show only the cabs that start or end at one of them on the Cabs page."
            >
              <PlacesField path={["places"]} priceListPlaces={cabPlaces} />
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google shows for the destination's main page.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
  );
}

const REACH_LABEL: Record<string, string> = { air: "By air", rail: "By rail", road: "By road" };

/** A part of the page the website fills in by itself: says where it is edited, with a button to that tab. */
function AutoCard({ id, title, text, tab, button }: { id: string; title: string; text: string; tab?: string; button?: string }) {
  const tabs = useEditorTabs();
  return (
    <EditorSectionCard
      id={id}
      title={title}
      text={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p>Filled in automatically. {text}</p>
          {tab && button && tabs ? (
            <button type="button" onClick={() => tabs.open(tab)} className="font-medium text-river underline underline-offset-4">
              {button} →
            </button>
          ) : null}
        </div>
      }
    />
  );
}

/**
 * The twelve months of weather as one table (month, high, low, rain) instead of twelve
 * folded items. The months are fixed, January first.
 */
function WeatherTable({ path }: { path: Path }) {
  const { data, errors } = useEditor();
  const months = (getAt(data, path) as { month: string }[] | undefined) ?? [];
  const key = pathKey(path);
  const problems = Object.entries(errors).filter(([k]) => k === key || k.startsWith(`${key}.`));
  return (
    <div id={`f-${path.join("-")}`} tabIndex={-1} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <p className="text-[0.9rem] font-medium">Weather by month</p>
      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="w-full min-w-[26rem] text-[0.9rem]">
          <thead>
            <tr className="border-b border-ink/10 text-left text-[0.8rem] text-moss">
              <th scope="col" className="px-3 py-2 font-medium">Month</th>
              <th scope="col" className="px-3 py-2 font-medium">High °C</th>
              <th scope="col" className="px-3 py-2 font-medium">Low °C</th>
              <th scope="col" className="px-3 py-2 font-medium">Rain mm</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m, i) => (
              <tr key={i} className="border-b border-ink/6 last:border-0">
                <th scope="row" className="px-3 py-1.5 text-left font-medium">{m.month || `Month ${i + 1}`}</th>
                <td className="px-2 py-1.5"><Cell path={[...path, i, "high"]} label={`${m.month} high`} step={0.1} /></td>
                <td className="px-2 py-1.5"><Cell path={[...path, i, "low"]} label={`${m.month} low`} step={0.1} /></td>
                <td className="px-2 py-1.5"><Cell path={[...path, i, "rain"]} label={`${m.month} rain`} step={1} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {problems.length ? (
        <ul className="text-[0.85rem] text-alert">
          {problems.slice(0, 4).map(([k, message]) => {
            const [i, field] = k.slice(key.length + 1).split(".");
            const month = i !== undefined ? months[Number(i)]?.month : undefined;
            return <li key={k}>{month ? `${month}${field ? ` ${field}` : ""}: ` : ""}{message}</li>;
          })}
        </ul>
      ) : (
        <p className="text-[0.82rem] text-moss">Average highest and lowest temperature, and total rain in the month.</p>
      )}
    </div>
  );
}

/** One number in the weather table. Keeps what was typed while it isn't a number yet (e.g. "4."). */
function Cell({ path, label, step }: { path: Path; label: string; step: number }) {
  const { data, set, errors, disabled } = useEditor();
  const value = getAt(data, path) as number | undefined;
  const error = errors[pathKey(path)];
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft !== null && Number(draft) === value ? draft : value === undefined || Number.isNaN(value) ? (draft ?? "") : String(value);
  const id = `f-${path.join("-")}`;
  return (
    <input
      id={id}
      aria-label={label}
      inputMode={step < 1 ? "decimal" : "numeric"}
      value={shown}
      disabled={disabled}
      onChange={(e) => {
        const raw = e.target.value.trim();
        setDraft(raw);
        set(path, raw === "" ? Number.NaN : Number(raw));
      }}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy(id, error)}
      className={`${inputClass(Boolean(error))} h-10 px-3 tabular-nums`}
    />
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

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** The cabs this destination shows on its own, each with what its card shows (read, never typed). */
function AutoCabs({ cabPages, places }: { cabPages: CabPickOption[]; places: readonly string[] }) {
  if (!places.length) return <p className="text-[0.9rem] text-alert sm:col-span-2">Add this destination’s places in the Settings tab: cabs are matched to them.</p>;
  const live = cabPages.filter((o) => !o.draft && cabPageTouches(o.places, places));
  const drafts = cabPages.filter((o) => o.draft && cabPageTouches(o.places, places));
  if (!live.length) return <p className="text-[0.9rem] text-moss sm:col-span-2">No published cab page starts or ends at these places yet.</p>;
  return (
    <ul className="flex flex-col gap-3 sm:col-span-2">
      {live.map((o) => (
        <li key={o.value} className="grid gap-4 rounded-xl border border-ink/10 p-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
          <div className="aspect-[4/3] w-26 overflow-clip rounded-lg border border-ink/10 bg-fog">
            {o.image && /^(\/|https:\/\/)/.test(o.image) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.image} alt="" className="size-full object-cover" />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-[0.88rem] text-moss">
            <p className="font-medium text-ink">{o.label}</p>
            <p>
              {o.fare ? (
                <>
                  <span className="font-semibold text-ink">from {inr(o.fare.amount)}</span> ({o.fare.from === "fares" ? "from Cab fares" : "typed on the cab page"})
                </>
              ) : (
                "No price"
              )}
              {o.places.length ? ` · ${o.places.join(" → ")}` : ""}
              {` · ${cabTypeLabel(o.type) ?? "no type"}`}
            </p>
            <a href={`${ADMIN_PATHS.cabPages}${o.id}/`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 self-start font-medium text-river underline underline-offset-4">
              Edit cab page ↗
            </a>
            {!o.image ? <p className="text-alert">No hero photo on the cab page: the card shows a placeholder.</p> : null}
            {!o.type ? <p className="text-alert">No cab type: the card shows only under “All”. Choose one on the cab page.</p> : null}
            {!o.fare ? <p className="text-alert">No price in Cab fares or on the cab page: the card shows none.</p> : null}
          </div>
        </li>
      ))}
      {drafts.length ? <li className="text-[0.85rem] text-moss">Not shown yet (draft cab pages): {drafts.map((o) => o.label.replace(/ \(draft\)$/, "")).join(", ")}.</li> : null}
    </ul>
  );
}
