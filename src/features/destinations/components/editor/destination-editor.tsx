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
import { headingsFor, type HeadingKey } from "@/content/destinations/headings";
import { destinationPath, destinationSectionPath } from "@/content/destinations/slugs";
import { destinationSchema, type DestinationData as Destination } from "@/content/destinations/schema";
import { ContentEditor, EditorSectionCard, EditorSubsection, useEditorTabs, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { Choices, ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Select, Text, describedBy, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { POPULAR, RECOMMENDED, TOP_RATED, type Label } from "@/content/labels/schema";
import { inputClass } from "@/features/admin-shell/components/ui";
import { issueFields } from "../../destinations-admin.schema";
import { cabTypeLabel } from "@/content/cabs/types";
import { cabPageTouches } from "@/features/cab-booking/cab-places";
import type { AdminDestination, CabPickOption, PickOption } from "../../destinations-admin.types";
import { blankDestination, newAttraction, newImage, newReview, newTheme, newTravelInfo } from "./blanks";
import { arrange } from "../../arrange";
import { PlacesField } from "./pickers";
import { ArrangeList, type ArrangeItem } from "./arrange-list";
import { attractionRowStandard, subPageSeoTitle, subPageTitle, subPageTitles, type SubPageKind } from "../../sub-page";

const TABS: readonly EditorTab[] = [
  {
    id: "main",
    label: "Main page",
    text: "In the same order as the destination's main page, top to bottom. Reviews, FAQs, travel information, guides and the parts at the bottom also show on its other pages.",
    href: destinationPath,
  },
  { id: "tours", label: "Tours page", text: "The page with every tour of this destination.", href: (slug) => destinationSectionPath(slug, "tours") },
  { id: "things", label: "Things to do page", text: "The experiences and tours set to show here (their “Show on”), arranged here.", href: (slug) => destinationSectionPath(slug, "experiences") },
  { id: "attractions", label: "Attractions page", text: "The places to see, each with its own page.", href: (slug) => destinationSectionPath(slug, "attractions") },
  { id: "cabs", label: "Cabs page", text: "Cab routes in this destination.", href: (slug) => destinationSectionPath(slug, "cabs") },
  { id: "settings", label: "Settings", text: "The page address, the destination's places, and what Google shows." },
];

/** The Tours and Things to do tabs' own parts: where each one's data lives and how it's named. */
const OWN = "Empty = the main page's. Fill it in to show something else on this page only.";
const SUB = {
  tours: { field: "toursPage", prefix: "tp", tab: "tours", page: "Tours page", same: "its Tours page" },
  things: { field: "thingsPage", prefix: "th", tab: "things", page: "Things to do page", same: "its Things to do page" },
  attractions: { field: "attractionsPage", prefix: "ap", tab: "attractions", page: "Attractions page", same: "its Attractions page" },
} as const;

const SECTIONS: readonly EditorSection[] = [
  // Main page, top to bottom.
  { tab: "main", id: "hero", title: "Top of the page", roots: ["name", "hero", "quickFacts"] },
  { tab: "main", id: "statement", title: "Must-visit section", roots: ["headings.mustVisit", "statement", "statementImages", "hero.intro"] },
  { tab: "main", id: "ways", title: "Ways to explore", roots: ["headings.ways"] },
  { tab: "main", id: "top-tours", title: "Top tours", roots: ["headings.tours", "sectionLabels.tours"] },
  { tab: "main", id: "places", title: "Places to visit", roots: ["headings.attractions", "sectionLabels.attractions"] },
  { tab: "main", id: "things-row", title: "Things to do", roots: ["headings.things", "sectionLabels.things"] },
  { tab: "main", id: "facts", title: "Good to know", roots: ["headings.facts", "facts"] },
  { tab: "main", id: "info", title: "Essential travel information", roots: ["headings.info", "info"] },
  { tab: "main", id: "guides", title: "Travel guides", roots: ["headings.guides", "guides"] },
  { tab: "main", id: "cabs-row", title: "Cabs", roots: ["headings.cabs"] },
  { tab: "main", id: "reviews", title: "Reviews", roots: ["headings.reviews", "reviews"] },
  { tab: "main", id: "faqs", title: "Questions (FAQs)", roots: ["headings.faqs", "faqs", "callback"] },
  { tab: "main", id: "nearby", title: "Related destinations", roots: ["headings.nearby", "nearby"] },
  { tab: "main", id: "why", title: "Why choose us", roots: ["headings.why", "why"] },
  { tab: "main", id: "links", title: "Explore links", roots: ["headings.links", "tagGroups"] },
  // Tours page, top to bottom. "tp-…": its own versions of the main page's parts.
  ...subPageSections("tours", [
    { id: "tour-themes", title: "Filters", roots: [] },
    { id: "tours", title: "Tours on this page", roots: ["tourOrder"] },
    { id: "interlude", title: "Box between the tours", roots: ["interlude"] },
    { id: "tp-attractions", title: "Top attractions", roots: ["sectionLabels.toursAttractions"] },
  ], [{ id: "tp-recommended", title: "Recommended tours", roots: ["sectionLabels.recommended"] }]),
  // Things to do page.
  ...subPageSections("things", [
    { id: "experience-themes", title: "Filters", roots: [] },
    { id: "things-cards", title: "Things to do on this page", roots: ["thingOrder"] },
    { id: "things-top", title: "Top experiences", roots: ["sectionLabels.topThings"] },
    { id: "th-attractions", title: "Top attractions", roots: ["sectionLabels.thingsAttractions"] },
  ], [{ id: "things-recommended", title: "Recommended things to do", roots: ["sectionLabels.recommendedThings"] }]),
  // Attractions page: the same shared parts as the other two (Phase 1, 14 Dec 2026).
  ...subPageSections("attractions", [
    { id: "ap-rows", title: "Top experiences & Popular tours", roots: ["attractionsPage.rows.topThings", "attractionsPage.rows.popular"] },
    { id: "attraction-themes", title: "Filters", roots: ["attractionThemes"] },
    { id: "attractions", title: "Attractions", roots: ["attractions", "attractionsPage.rows.places", "attractionsPage.rows.morePlaces", "attractionsPage.rows.placeFaqs"] },
    { id: "itineraries", title: "Itineraries", roots: ["itineraries", "attractionsPage.rows.itineraries"] },
  ], [{ id: "ap-more-tours", title: "More tours", roots: ["sectionLabels.attractionsTours", "attractionsPage.rows.moreTours"] }]),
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
  attractionThemes: "Attraction themes", id: "Id",
  days: "Days", from: "From",
  interlude: "Box between tours", cta: "Button text", attractions: "Attraction", stops: "Stops", details: "Page details", about: "About",
  themes: "Themes", cabs: "Cab card", fare: "Fare", tour: "Tour taken", info: "Travel info", bestTime: "Best time to visit", seasons: "Season",
  months: "Month", verdict: "Verdict", reach: "How to reach", mode: "Way", weather: "Weather", note: "Note", month: "Month", high: "High",
  low: "Low", rain: "Rain", itineraries: "Itinerary", plan: "Day", places: "Places", quickFacts: "Quick fact", value: "Value",
  facts: "Good-to-know fact", why: "Reason", callback: "Callback box", attractionsPage: "Attractions page", toursPage: "Tours page", thingsPage: "Things to do page",
  headings: "Section title", mustVisit: "Must-visit", ways: "Ways to explore", links: "Explore links",
  labels: "Labels", sectionLabels: "Section label",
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
  labels,
  blogPosts,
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
  /** Every label (Admin → Labels), for the sections' choice and the attractions' ticks. */
  labels: Label[];
  /** Every blog post (drafts too, marked), for an itinerary's "Read full itinerary" link. */
  blogPosts: { value: string; label: string }[];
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
        const attractionThemes = themeOptions(data.attractionThemes);
        // What each main-page section will show: the picked items carrying the label chosen for it.
        const labelOptions = labels.map((l) => ({ value: l.id, label: l.name }));
        const sections = data.sectionLabels ?? { tours: POPULAR, attractions: POPULAR, things: RECOMMENDED, recommended: RECOMMENDED };
        const nameOf = (id: string) => labels.find((l) => l.id === id)?.name ?? "Popular";
        // The Attractions page's standard row titles, shown greyed in its title boxes.
        const rowStandard = attractionRowStandard(data.name || "…");
        // "Top attractions" on the Tours and Things to do pages: each page's own label choice.
        const attractionsRow = (key: "toursAttractions" | "thingsAttractions") => {
          const chosen = sections[key] ?? POPULAR;
          const count = data.attractions.filter((a) => (a.labels ?? []).includes(chosen)).length;
          return (
            <AutoCard
              id={key === "toursAttractions" ? "tp-attractions" : "th-attractions"}
              title="Top attractions"
              text={`The “Top attractions in …” row: the attractions labelled “${nameOf(chosen)}” (${count} of ${data.attractions.length} now), in the Attractions tab's order. With none, the row is hidden. Tick labels on each attraction in the Attractions page tab.`}
              tab="attractions"
              button="Edit attractions"
            >
              <Select path={["sectionLabels", key]} label="Show attractions labelled" options={labelOptions} hint="Only this page. The main page's “Places to visit” and the other page have their own choice." />
            </AutoCard>
          );
        };
        // The tours and experiences that tick this destination (drafts too, marked), on the
        // page(s) their "Show on" names, as the website will order them: the arranged order,
        // unarranged ones first (14 Dec 2026).
        const ticks = (o: PickOption) => Boolean(data.slug) && o.destinations.includes(data.slug);
        type Ticked = PickOption & { kind: "tour" | "experience" };
        const mine: Ticked[] = [...tours.filter(ticks).map((t) => ({ ...t, kind: "tour" as const })), ...experiences.filter(ticks).map((e) => ({ ...e, kind: "experience" as const }))];
        const item = (o: Ticked, key: string, kindNote: boolean): ArrangeItem & { option: PickOption } => ({
          key,
          title: o.title,
          note: [kindNote ? o.kind : "", o.duration, o.showOn === "both" ? "also on the other page" : "", o.draft ? "draft, not shown until published" : ""].filter(Boolean).join(" · "),
          href: `${o.kind === "tour" ? ADMIN_PATHS.tours : ADMIN_PATHS.experiences}${o.id}/`,
          createdAt: o.createdAt,
          option: o,
        });
        // Tours page keys are addresses (tours and experiences share them); Things to do: "kind:slug".
        const tourItems = mine.filter((o) => o.showOn !== "things").map((o) => item(o, o.slug, o.kind === "experience"));
        const thingItems = mine.filter((o) => o.showOn !== "tours").map((o) => item(o, `${o.kind}:${o.slug}`, true));
        const liveTours = arrange(tourItems, data.tourOrder ?? []).filter((i) => !i.option.draft);
        // "Top tours" takes every tour and experience here with its label, whichever page it's on.
        const topTours = mine.filter((o) => !o.draft && o.labels.includes(sections.tours)).length;
        const liveMine = mine.filter((o) => !o.draft).length;
        const topAttractions = data.attractions.filter((a) => (a.labels ?? []).includes(sections.attractions)).length;
        const liveThings = thingItems.filter((i) => !i.option.draft);
        const topThings = liveThings.filter((i) => i.option.labels.includes(sections.things)).length;
        const notTicked = data.slug ? `No tour or experience ticks this destination yet. Tick “${data.name || data.slug}” in a tour's or experience's own editor (Settings → Where this shows).` : "Save this destination first; then tick it in a tour's or experience's own editor (Settings → Where this shows).";
        // What each title shows when its box is empty; the three label rows are named after their label.
        const labelOf = (id: string | undefined) => labels.find((l) => l.id === id);
        const standard = headingsFor(data.name || "…", undefined, {
          tours: labelOf(data.sectionLabels?.tours),
          attractions: labelOf(data.sectionLabels?.attractions),
          things: labelOf(data.sectionLabels?.things),
        });
        const title = (key: HeadingKey) => <SectionTitle path={["headings", key]} standard={standard[key]} />;
        // The Things to do page's two rows, each following the label chosen for it.
        const thingsRow = (key: "topThings" | "recommendedThings") => {
          const chosen = sections[key] ?? (key === "topThings" ? TOP_RATED : RECOMMENDED);
          const count = liveThings.filter((i) => i.option.labels.includes(chosen)).length;
          const where = key === "topThings" ? "The “Top … experiences” row (on this page, the Tours page and the Attractions page)" : "The “Recommended things to do in …” row near the bottom";
          return (
            <AutoCard
              id={key === "topThings" ? "things-top" : "things-recommended"}
              title={key === "topThings" ? "Top experiences" : "Recommended things to do"}
              text={`${where}: the things to do on this page labelled “${nameOf(chosen)}”, in this page's order (${count} of ${liveThings.length} now). With none, the row is hidden. Labels are ticked in each experience's or tour's own editor, or for many at once on Admin → Labels.`}
            >
              <Select path={["sectionLabels", key]} label="Show things to do labelled" options={labelOptions} hint="A label is shared: an experience with it shows in this row on every destination it ticks." />
            </AutoCard>
          );
        };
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
              {title("mustVisit")}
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
                hint="The first paragraph shows in full; the rest sit behind “Read more”. Also the intro on the Tours, Things to do and Attractions pages, unless they have their own."
              />
            </EditorSectionCard>

            <AutoCard id="ways" title="Ways to explore" text="The four big links (tours, things to do, attractions, cabs) and their counts are filled in by the website.">
              {title("ways")}
            </AutoCard>
            <AutoCard
              id="top-tours"
              title="Top tours"
              text={`The tours and experiences of this destination labelled “${nameOf(sections.tours)}”, whichever page they show on: ${topTours} of ${liveMine} now. Also the “Popular … tours” row on its other pages. Labels are ticked in each tour's or experience's own editor.`}
              tab="tours"
              button="Edit tours"
            >
              {title("tours")}
              <Select path={["sectionLabels", "tours"]} label="Show tours labelled" options={labelOptions} hint="Also the “popular” tours on this destination's other pages. Labels are made on Admin → Labels." />
            </AutoCard>
            <AutoCard
              id="places"
              title="Places to visit"
              text={`The attractions labelled “${nameOf(sections.attractions)}”: ${topAttractions} of ${data.attractions.length} now. Tick labels on each attraction in the Attractions page tab.`}
              tab="attractions"
              button="Edit attractions"
            >
              {title("attractions")}
              <Select path={["sectionLabels", "attractions"]} label="Show attractions labelled" options={labelOptions} />
            </AutoCard>
            <AutoCard
              id="things-row"
              title="Things to do"
              text={`The experiences and short tours on the Things to do page tab labelled “${nameOf(sections.things)}”: ${topThings} of ${liveThings.length} now. Labels are ticked in each experience's or tour's own editor.`}
              tab="things"
              button="Edit things to do"
            >
              {title("things")}
              <Select path={["sectionLabels", "things"]} label="Show things to do labelled" options={labelOptions} />
            </AutoCard>

            <EditorSectionCard id="facts" title="Good to know" text="The facts with a big figure, on the pale band.">
              {title("facts")}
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

            <EditorSectionCard id="info" title="Essential travel information" text="The three tabs on the page: Best time to visit, How to reach and Weather. Also shows on the Tours, Things to do and Attractions pages, unless that page has its own.">
              {title("info")}
              <TravelInfoFields path={["info"]} label="Show travel information" />
            </EditorSectionCard>

            <EditorSectionCard id="guides" title="Travel guides" text="The guide cards (the handbook). Also shows on the other pages, unless that page has its own.">
              {title("guides")}
              <GuideFields path={["guides"]} />
            </EditorSectionCard>

            <AutoCard id="cabs-row" title="Cabs" text={`The cab cards from the Cabs page tab (${cabPages.filter((o) => !o.draft && cabPageTouches(o.places, data.places)).length} now).`} tab="cabs" button="Edit cabs">
              {title("cabs")}
            </AutoCard>

            <EditorSectionCard id="reviews" title="Reviews" text="Also shows on the Tours, Things to do, Attractions and Cabs pages, unless that page has its own.">
              {title("reviews")}
              <ReviewFields path={["reviews"]} />
            </EditorSectionCard>

            <EditorSectionCard id="faqs" title="Questions (FAQs)" text="Also used on the other pages, unless that page has its own questions.">
              {title("faqs")}
              <FaqList path={["faqs"]} />
              <CallbackFields path={["callback"]} />
            </EditorSectionCard>

            <EditorSectionCard id="nearby" title="Related destinations" text="The “Popular related destinations” cards.">
              {title("nearby")}
              <NearbyFields path={["nearby"]} />
            </EditorSectionCard>

            <EditorSectionCard id="why" title="Why choose us" text="The reasons near the bottom of the page.">
              {title("why")}
              <ReasonFields path={["why"]} />
            </EditorSectionCard>

            <EditorSectionCard id="links" title="Explore links" text="The blocks of links at the very bottom.">
              {title("links")}
              <LinkBlockFields path={["tagGroups"]} />
            </EditorSectionCard>

            {/* ------------------------------------------------ Tours page */}

            <SubPageTop kind="tours" name={data.name} tagline={data.hero?.tagline} />

            <AutoCard
              id="tour-themes"
              title="Filters"
              text="The filter chips above the tour cards are the themes the tours on this page have ticked, in the order of Admin → Themes. A theme shows once a tour uses it."
            />

            <EditorSectionCard
              id="tours"
              title="Tours on this page"
              text="Every tour and experience that ticks this destination with “Show on” set to Tours page or Both, in its own editor (Settings → Where this shows). Here you only arrange the order; to add or remove one, change that tour or experience. The card's title, photos, duration, price, route and rating come from it."
            >
              <ArrangeList path={["tourOrder"]} label="Tours" items={tourItems} empty={notTicked} />
            </EditorSectionCard>

            <EditorSectionCard id="interlude" title="Box between the tours" text="The dark box shown after the first few tour cards.">
              <Text path={["interlude", "title"]} label="Heading" wide />
              <LongText path={["interlude", "text"]} label="Text" rows={2} />
              <Text path={["interlude", "cta"]} label="Button text" />
            </EditorSectionCard>

            {attractionsRow("toursAttractions")}

            <SubPageCards kind="tours" name={data.name}>
                <AutoCard
                  id="tp-recommended"
                  title="Recommended tours"
                  text={`The “Recommended … tours” row near the bottom: the tours on this page labelled “${nameOf(sections.recommended)}”, in this page's order (${liveTours.filter((i) => i.option.labels.includes(sections.recommended)).length} of ${liveTours.length} now). With none, the row is hidden. Labels are ticked in each tour's own editor, or for many at once on Admin → Labels.`}
                >
                  <Select path={["sectionLabels", "recommended"]} label="Show tours labelled" options={labelOptions} hint="A label is shared: a tour with it is recommended on every destination it ticks. For a different choice here, make a label of its own on Admin → Labels." />
                </AutoCard>
            </SubPageCards>

            {/* ------------------------------------------------ Things to do page */}

            <SubPageTop kind="things" name={data.name} tagline={data.hero?.tagline} />

            <AutoCard
              id="experience-themes"
              title="Filters"
              text="The filter chips above the cards are the themes the experiences and tours on this page have ticked, in the order of Admin → Themes."
            />

            <EditorSectionCard
              id="things-cards"
              title="Things to do on this page"
              text="Every experience and tour that ticks this destination with “Show on” set to Things to do page or Both, in its own editor (Settings → Where this shows). Here you only arrange the order; to add or remove one, change that experience or tour. Also shown in “Things to do” on the main page, by label."
            >
              <ArrangeList path={["thingOrder"]} label="Things to do" items={thingItems} empty={notTicked} />
            </EditorSectionCard>

            {thingsRow("topThings")}

            {attractionsRow("thingsAttractions")}

            <SubPageCards kind="things" name={data.name}>
              {thingsRow("recommendedThings")}
            </SubPageCards>

            {/* ------------------------------------------------ Attractions page */}

            <SubPageTop kind="attractions" name={data.name} tagline={data.hero?.tagline} attractions={data.attractions.length} />

            <AutoCard
              id="ap-rows"
              title="Top experiences & Popular tours"
              text="The two rows under the photos fill themselves: “Top … experiences” follows the label chosen on the Things to do page tab, “Popular … tours” the one on the Main page tab (Top tours). Only their titles are set here."
            >
              <PageHeading path={["attractionsPage", "rows", "topThings"]} standard={rowStandard.topThings} />
              <PageHeading path={["attractionsPage", "rows", "popular"]} standard={rowStandard.popular} />
            </AutoCard>

            <EditorSectionCard id="attraction-themes" title="Filters" text="The filter chips above the attractions.">
              <ThemeList path={["attractionThemes"]} label="Attraction themes" />
            </EditorSectionCard>

            <EditorSectionCard id="attractions" title="Attractions" text="Each attraction has its own page at /destinations/<address>/attractions/<its address>/. They also show in “Places to visit” on the main page.">
              <PageHeading path={["attractionsPage", "rows", "places"]} standard={rowStandard.places} />
              <EditorSubsection title="On each attraction's own page" text="Two titles that show on every attraction's page. “Tours and experiences that visit …” names each attraction, so it stays automatic.">
                <PageHeading path={["attractionsPage", "rows", "morePlaces"]} standard={rowStandard.morePlaces} />
                <PageHeading path={["attractionsPage", "rows", "placeFaqs"]} standard={rowStandard.placeFaqs} />
              </EditorSubsection>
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
                    <Choices path={[...p, "labels"]} label="Labels" options={labelOptions} hint="“Top attractions” on the main page shows the attractions with the label chosen there. A label with its badge on shows on the attraction's card." />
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

            <EditorSectionCard id="itineraries" title="Itineraries" text="Day-by-day trip plans (“3 days in Meghalaya”), not priced. Shown on the Main, Tours, Things to do and Attractions pages.">
              <PageHeading path={["attractionsPage", "rows", "itineraries"]} standard={rowStandard.itineraries} hint="The title of this row on the Attractions page only." />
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
                    <Select
                      path={[...p, "blog"]}
                      label="Blog post"
                      options={blogPosts}
                      optional
                      wide
                      hint="The post with the full itinerary. The card gets a “Read full itinerary” button that opens it. None, or a draft post: no button."
                    />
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

            <SubPageCards kind="attractions" name={data.name}>
              <AutoCard
                id="ap-more-tours"
                title="More tours"
                text={`The “More … tours” row near the bottom: the tours on the Tours page labelled “${nameOf(sections.attractionsTours ?? RECOMMENDED)}”, in that page's order (${liveTours.filter((i) => i.option.labels.includes(sections.attractionsTours ?? RECOMMENDED)).length} of ${liveTours.length} now). With none, the row is hidden.`}
                tab="tours"
                button="Edit tours"
              >
                <PageHeading path={["attractionsPage", "rows", "moreTours"]} standard={rowStandard.moreTours} />
                <Select path={["sectionLabels", "attractionsTours"]} label="Show tours labelled" options={labelOptions} hint="Labels are ticked in each tour's own editor, or for many at once on Admin → Labels." />
              </AutoCard>
            </SubPageCards>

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
function AutoCard({ id, title, text, tab, button, children }: { id: string; title: string; text: string; tab?: string; button?: string; children?: React.ReactNode }) {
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
    >
      {children}
    </EditorSectionCard>
  );
}

/**
 * The section's title on the main page. Empty = the standard title (shown greyed in
 * the box). Only the main page uses it; the other pages keep their standard titles.
 */
function SectionTitle({ path, standard }: { path: Path; standard: string }) {
  return <Text path={path} label="Section title" optional wide maxLength={120} placeholder={standard} hint="Leave empty to show the title shown greyed (for the tours, attractions and things to do rows it follows the chosen label). Changes the main page only." />;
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

/* The field groups used on the main page and again (with their own path) on the sub-page tabs. */

function TravelInfoFields({ path, label }: { path: Path; label: string }) {
  return (
    <Optional path={path} label={label} make={newTravelInfo}>
      <EditorSubsection title="1. Best time to visit" text="The first tab. Its month bars come from the weather table in part 3.">
        <LongText path={[...path, "bestTime", "summary"]} label="Summary" rows={2} hint="The large sentence at the top of the tab." />
        <List
          path={[...path, "bestTime", "seasons"]}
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
          path={[...path, "reach"]}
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
        <WeatherTable path={[...path, "weather", "months"]} />
        <LongText path={[...path, "weather", "note"]} label="Note under the chart" rows={2} />
      </EditorSubsection>
    </Optional>
  );
}

function GuideFields({ path }: { path: Path }) {
  return (
    <List path={path} label="Guides" make={() => ({ title: "", tag: "", minutes: 5, image: newImage() })} addLabel="Add guide" title={(g: { title: string }) => g.title || "New guide"}>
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
  );
}

function ReviewFields({ path }: { path: Path }) {
  return (
    <List path={path} label="Reviews" make={newReview} addLabel="Add review" title={(r: { name: string; rating: number }) => `${r.name || "New review"} · ${r.rating}★`}>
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
  );
}

function NearbyFields({ path, linkHint = "e.g. /shillong-tourism/" }: { path: Path; linkHint?: string }) {
  return (
    <List path={path} label="Destinations" make={() => ({ name: "", text: "", image: newImage(), href: "" })} addLabel="Add destination" title={(n: { name: string }) => n.name || "New destination"}>
      {(p) => (
        <>
          <Text path={[...p, "name"]} label="Name" />
          <Text path={[...p, "href"]} label="Link" hint={linkHint} />
          <LongText path={[...p, "text"]} label="Text" rows={2} />
          <ImageFields path={[...p, "image"]} />
        </>
      )}
    </List>
  );
}

function ReasonFields({ path }: { path: Path }) {
  return (
    <List path={path} label="Reasons" make={() => ({ title: "", text: "" })} addLabel="Add reason" title={(w: { title: string }) => w.title || "New reason"}>
      {(p) => (
        <>
          <Text path={[...p, "title"]} label="Heading" wide />
          <LongText path={[...p, "text"]} label="Text" rows={2} />
        </>
      )}
    </List>
  );
}

function LinkBlockFields({ path }: { path: Path }) {
  return (
    <List path={path} label="Link blocks" make={() => ({ title: "", links: [{ label: "", href: "" }] })} addLabel="Add link block" title={(g: { title: string }) => g.title || "New link block"}>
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
  );
}

/* ------------------------------------------- The Tours and Things to do tabs' own parts */

/**
 * A sub-page tab's section list, in the page's order: its top, the page's own cards
 * (`lists`), its reviews, info and guides, the row(s) chosen by label (`rows`), then its
 * FAQs, nearby, reasons, links and Google text. The same for the Tours and Things to do pages.
 */
function subPageSections(kind: SubPageKind, lists: Omit<EditorSection, "tab">[], rows: Omit<EditorSection, "tab">[]): EditorSection[] {
  const { field: f, prefix: p, tab } = SUB[kind];
  const own = (id: string, title: string, roots: string[]) => ({ tab, id: `${p}-${id}`, title, roots });
  return [
    own("top", "Top of the page", [`${f}.title`, `${f}.tagline`, `${f}.intro`]),
    ...lists.map((s) => ({ ...s, tab })),
    own("reviews", "Reviews", [`${f}.headings.reviews`, `${f}.reviews`]),
    own("info", "Important information", [`${f}.headings.info`, `${f}.info`]),
    own("guides", "Travel guides", [`${f}.headings.guides`, `${f}.guides`]),
    ...rows.map((s) => ({ ...s, tab })),
    own("faqs", "Questions (FAQs)", [`${f}.headings.faqs`, `${f}.faqs`, `${f}.callback`]),
    own("nearby", subPageTitles("…", kind).nearby, [`${f}.headings.nearby`, `${f}.nearby`]),
    own("why", "Why choose us", [`${f}.headings.why`, `${f}.why`]),
    own("links", "Explore links", [`${f}.headings.links`, `${f}.tagGroups`]),
    own("seo", "Search engines", [`${f}.seo`]),
  ];
}

/** "Top of the page" on a sub-page tab: its big title, the line under it and its intro. */
function SubPageTop({ kind, name, tagline, attractions = 0 }: { kind: SubPageKind; name: string; tagline?: string; attractions?: number }) {
  const { field: f, prefix: p } = SUB[kind];
  return (
    <EditorSectionCard id={`${p}-top`} title="Top of the page" text="The big title over the photos, the line under it, and the text under the photos. The photos are the main page's.">
      <Text path={[f, "title"]} label="Title" optional wide maxLength={120} placeholder={subPageTitle(name || "…", kind, attractions)} hint="Leave empty to show the title shown greyed." />
      <Text path={[f, "tagline"]} label="Line under the title" optional wide maxLength={300} placeholder={tagline || "The main page's tagline"} hint="Leave empty to show the main page's tagline (shown greyed)." />
      <Lines path={[f, "intro"]} label="Text under the photos" paragraphs rows={5} hint={`The first paragraph shows in full; the rest sit behind “Read more”. ${OWN}`} />
    </EditorSectionCard>
  );
}

/**
 * The rest of a sub-page tab's own parts, in the page's order. `children` (the row chosen
 * by label) sits between the travel guides and the FAQs, as on the page.
 */
function SubPageCards({ kind, name, children }: { kind: SubPageKind; name: string; children?: React.ReactNode }) {
  const { field: f, prefix: p, page, same } = SUB[kind];
  const standard = subPageTitles(name || "…", kind);
  const heading = (key: keyof typeof standard) => <PageHeading path={[f, "headings", key]} standard={standard[key]} />;
  return (
    <>
      <EditorSectionCard id={`${p}-reviews`} title="Reviews" text={`The review cards. ${OWN} The big rating number comes from the tours and experiences.`}>
        {heading("reviews")}
        <ReviewFields path={[f, "reviews"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-info`} title="Important information" text="Best time to visit, How to reach and Weather. Without its own, the page shows the main page's.">
        {heading("info")}
        <TravelInfoFields path={[f, "info"]} label="Has its own travel information" />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-guides`} title="Travel guides" text={`The guide cards, in the same box as the main page. ${OWN}`}>
        {heading("guides")}
        <GuideFields path={[f, "guides"]} />
      </EditorSectionCard>

      {children}

      <EditorSectionCard id={`${p}-faqs`} title="Questions (FAQs)" text={`The questions and the “Couldn't find what you're looking for?” box. ${OWN}`}>
        {heading("faqs")}
        <FaqList path={[f, "faqs"]} />
        <CallbackFields path={[f, "callback"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-nearby`} title={standard.nearby} text={`The other destinations' cards, as on the main page. A destination's address (/destinations/kaziranga/) opens ${same}. ${OWN}`}>
        {heading("nearby")}
        <NearbyFields path={[f, "nearby"]} linkHint={`e.g. /destinations/kaziranga/ (opens ${same}) or /kaziranga-tour-packages/`} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-why`} title="Why choose us" text={`The reasons near the bottom of the page. ${OWN}`}>
        {heading("why")}
        <ReasonFields path={[f, "why"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-links`} title="Explore links" text={`The blocks of links at the very bottom. ${OWN}`}>
        {heading("links")}
        <LinkBlockFields path={[f, "tagGroups"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-seo`} title="Search engines" text={`What Google shows for the ${page}.`}>
        <Text path={[f, "seo", "title"]} label="Page title" optional wide maxLength={60} placeholder={subPageSeoTitle(name || "…", kind)} hint="Leave empty to use the title shown greyed." />
        <LongText
          path={[f, "seo", "description"]}
          label="Description"
          optional
          rows={3}
          maxLength={160}
          hint={kind !== "tours" ? "Leave empty to use this page's first intro paragraph, or the main page's description (Settings tab)." : "Leave empty to use the main page's description (Settings tab)."}
        />
      </EditorSectionCard>
    </>
  );
}

/** A sub-page's own title for a section; empty = the standard one, shown greyed. */
function PageHeading({ path, standard, hint }: { path: Path; standard: string; hint?: string }) {
  return <Text path={path} label="Section title" optional wide maxLength={120} placeholder={standard} hint={hint ? `${hint} Leave empty to show the title shown greyed.` : "Leave empty to show the title shown greyed."} />;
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
