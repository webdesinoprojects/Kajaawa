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
import { RowCardsPicker } from "./row-cards-picker";
import type { RowChoice } from "../../row-choice.types";
import { useState } from "react";
import { LinkPagesProvider, PageLinkPicker, useLinkPages } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { AddedGap, makeGaps } from "@/features/sections/components/added-sections-editor";
import { DESTINATION_SLOTS, THEME_PAGE_SLOTS } from "@/features/destinations/destination-slots";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import type { BlogRowOption } from "@/features/blog/blog-admin.types";
import { PostRowCards } from "./post-row-cards";
import { headingsFor, type HeadingKey } from "@/content/destinations/headings";
import { destinationExperienceThemePath, destinationPath, destinationPlacesThemePath, destinationSectionPath, destinationThemePath } from "@/content/destinations/slugs";
import { PanelSwitcher } from "@/features/admin-shell/components/panel-switcher";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { PREVIEW_CHOICE_EVENT, type PreviewChoice } from "@/features/live-preview/live-preview";
import type { AttractionThemePageChoice, ExperienceThemePageChoice, ThemePageChoice } from "../../server/theme-pages";
import { TRAVEL_TAB_TITLES, type DestinationData as Destination } from "@/content/destinations/schema";
import { ContentEditor, EditorSectionCard, EditorSubsection, useEditorTabs, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { CodedAddress, FilmField, ImageFields, Lines, List, LongText, NumberField, Optional, PhotoField, Select, SharePhotoField, Text, Toggle, describedBy, getAt, pathKey, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { PhotoList } from "@/features/admin-shell/components/photo-list";
import { POPULAR, RECOMMENDED, TOP_RATED, type Label } from "@/content/labels/schema";
import { inputClass } from "@/features/admin-shell/components/ui";
import { destinationGoodToAdd } from "../../destination-missing";
import { checkDestination, checkDestinationDraft } from "../../destinations-admin.schema";
import type { AdminDestination, CabPickOption, PickOption } from "../../destinations-admin.types";
import { blankDestination, newImage, newTravelInfo } from "./blanks";
import { arrange } from "../../arrange";
import { ArrangeList, type ArrangeItem } from "./arrange-list";
import { attractionRowStandard, cabRowStandard, cabsSeoDescription, popularToursStandard, subPageSeoTitle, subPageTitle, subPageTitles, toursAttractionsStandard, toursThingsStandard, TOP_ATTRACTIONS_MAX, type SubPageKind } from "../../sub-page";

const TABS: readonly EditorTab[] = [
  {
    id: "main",
    label: "Main page",
    text: "In the same order as the destination's main page, top to bottom. Reviews, FAQs, travel information, guides and the parts at the bottom also show on its other pages.",
    href: destinationPath,
  },
  { id: "tours", label: "Tours page", text: "The page with every tour of this destination. Hidden on the website until it has a tour.", href: (slug) => destinationSectionPath(slug, "tours") },
  { id: "things", label: "Things to do page", text: "The experiences and tours set to show here (their “Show on”), arranged here. Hidden on the website until it has one.", href: (slug) => destinationSectionPath(slug, "experiences") },
  { id: "attractions", label: "Attractions page", text: "The places to see, each with its own page. Hidden on the website until it has one.", href: (slug) => destinationSectionPath(slug, "attractions") },
  { id: "cabs", label: "Cabs page", text: "Cab routes in this destination. Hidden on the website until a cab page or a cab price ticks this destination.", href: (slug) => destinationSectionPath(slug, "cabs") },
  {
    id: "themes",
    label: "Theme pages",
    text: "The pages for one theme: the Tours page's, such as …/family-tours/, the Things to do page's, such as …/adventure-things-to-do/, and the Attractions page's, such as …/waterfalls-places/ (their “See all” buttons open them). Their cards fill themselves; the words and photo can be their own.",
  },
  { id: "settings", label: "Settings", text: "The page address and what Google shows." },
];

/** The Tours and Things to do tabs' own parts: where each one's data lives and how it's named. */
const OWN = "Empty = the main page's. Fill it in to show something else on this page only.";
const SUB = {
  tours: { field: "toursPage", prefix: "tp", tab: "tours", page: "Tours page", same: "its Tours page" },
  things: { field: "thingsPage", prefix: "th", tab: "things", page: "Things to do page", same: "its Things to do page" },
  attractions: { field: "attractionsPage", prefix: "ap", tab: "attractions", page: "Attractions page", same: "its Attractions page" },
  cabs: { field: "cabsPage", prefix: "cp", tab: "cabs", page: "Cabs page", same: "its Cabs page" },
} as const;

/** Which blog-row page each sub-page tab is. */
const POST_PAGE = { tours: "tours", things: "experiences", attractions: "attractions" } as const;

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
  { tab: "main", id: "main-post-itineraries", title: "Itineraries", roots: ["postRows.overview.itinerariesTitle", "postRows.overview.itineraries"] },
  { tab: "main", id: "main-post-guides", title: "Travel guides (blog)", roots: ["postRows.overview.guidesTitle", "postRows.overview.guides"] },
  { tab: "main", id: "guides", title: "Travel guides", roots: ["headings.guides", "guides"] },
  { tab: "main", id: "cabs-row", title: "Cabs", roots: ["headings.cabs"] },
  { tab: "main", id: "reviews", title: "Reviews", roots: ["headings.reviews", "reviews"] },
  { tab: "main", id: "faqs", title: "Questions (FAQs)", roots: ["headings.faqs", "faqs", "callback"] },
  { tab: "main", id: "nearby", title: "Related destinations", roots: ["headings.nearby", "nearby"] },
  { tab: "main", id: "why", title: "Why choose us", roots: ["headings.why", "why"] },
  { tab: "main", id: "links", title: "Explore links", roots: ["headings.links", "tagGroups", "moreLinks"] },
  // Tours page, top to bottom. "tp-…": its own versions of the main page's parts.
  ...subPageSections("tours", [
    { id: "tp-popular", title: "Popular tours", roots: ["toursPage.popularTitle", "sectionLabels.toursPopular"] },
    { id: "tour-themes", title: "Filters", roots: [] },
    { id: "tours", title: "Tours on this page", roots: ["tourOrder"] },
    { id: "interlude", title: "Box between the tours", roots: ["interlude"] },
    { id: "tp-things", title: "Top experiences", roots: ["toursPage.thingsTitle", "sectionLabels.toursThings"] },
    { id: "tp-attractions", title: "Top attractions", roots: ["toursPage.attractionsTitle", "sectionLabels.toursAttractions"] },
  ], [{ id: "tp-recommended", title: "Recommended tours", roots: ["sectionLabels.recommended"] }]),
  // Things to do page.
  ...subPageSections("things", [
    { id: "things-top", title: "Top experiences", roots: ["thingsPage.topTitle", "sectionLabels.topThings"] },
    { id: "experience-themes", title: "Filters", roots: [] },
    { id: "things-cards", title: "Things to do on this page", roots: ["thingOrder"] },
    { id: "th-interlude", title: "Box between the things to do", roots: ["thingsPage.interlude"] },
    { id: "th-popular", title: "Popular tours", roots: ["thingsPage.toursTitle", "sectionLabels.thingsTours"] },
    { id: "th-attractions", title: "Top attractions", roots: ["thingsPage.attractionsTitle", "sectionLabels.thingsAttractions"] },
  ], [{ id: "things-recommended", title: "Recommended things to do", roots: ["sectionLabels.recommendedThings"] }]),
  // Attractions page: the same shared parts as the other two (Phase 1, 14 Dec 2026).
  ...subPageSections("attractions", [
    { id: "ap-things", title: "Top experiences", roots: ["attractionsPage.rows.topThings", "attractionsPage.picks.topThings"] },
    { id: "ap-popular", title: "Popular tours", roots: ["attractionsPage.rows.popular", "attractionsPage.picks.popular"] },
    { id: "attractions", title: "Attractions", roots: ["attractionOrder", "attractions", "attractionsPage.rows.places", "attractionsPage.rows.morePlaces", "attractionsPage.rows.placeFaqs"] },
    { id: "ap-post-itineraries", title: "Itineraries", roots: ["attractionsPage.rows.itineraries", "postRows.attractions.itinerariesTitle", "postRows.attractions.itineraries"] },
    { id: "ap-post-guides", title: "Travel guides (blog)", roots: ["postRows.attractions.guidesTitle", "postRows.attractions.guides"] },
  ], [{ id: "ap-more-tours", title: "More tours", roots: ["attractionsPage.rows.moreTours", "attractionsPage.picks.moreTours"] }]),
  // Cabs page: the same shared parts as the other pages, without travel information and guides (16 Dec 2026).
  ...subPageSections("cabs", [
    { id: "cp-book", title: "Booking box", roots: ["cabsPage.rows.book"] },
    { id: "cabs", title: "Cab routes", roots: ["cabOrder", "cabsPage.rows.cabs"] },
    { id: "cp-outstation", title: "Popular outstation routes", roots: ["cabsPage.rows.outstation"] },
    { id: "cp-packages", title: "Sightseeing taxi packages", roots: ["cabsPage.rows.packages"] },
    { id: "cp-transfers", title: "Airport transfers & hourly", roots: ["cabsPage.rows.transfers", "cabsPage.rows.hourly"] },
  ], []),
  // Settings.
  { tab: "themes", id: "theme-pages", title: "Tour theme pages", roots: ["themePages"] },
  { tab: "themes", id: "experience-theme-pages", title: "Experience theme pages", roots: ["experienceThemePages"] },
  { tab: "themes", id: "places-theme-pages", title: "Places theme pages", roots: ["attractionThemePages"] },
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

/** Where staff can add their own sections (30 Dec 2026): each page has its own list. The theme pages' are inside ThemePagesCard. */
const GAPS = makeGaps([
  { path: ["added"], slots: DESTINATION_SLOTS.main },
  { path: ["toursPage", "added"], slots: DESTINATION_SLOTS.tours },
  { path: ["thingsPage", "added"], slots: DESTINATION_SLOTS.things },
  { path: ["attractionsPage", "added"], slots: DESTINATION_SLOTS.attractions },
  { path: ["cabsPage", "added"], slots: DESTINATION_SLOTS.cabs },
]);

/** Theme page sections → the page the live preview shows (app/desk-7q4m9/live-preview/destination). */
const THEME_PREVIEW: Record<string, string> = { "theme-pages": "theme-tours", "experience-theme-pages": "theme-things", "places-theme-pages": "theme-places" };

const titled = (id: string) => `[aria-labelledby="${id}"]`;
/** The parts every sub-page tab shares, by the tab's prefix. */
const sharedTargets = (prefix: string, postPage: string) => ({
  [`${prefix}-top`]: "top",
  [`${prefix}-photo`]: "top",
  [`${prefix}-reviews`]: "#reviews",
  [`${prefix}-info`]: titled("info-title"),
  [`${prefix}-post-itineraries`]: titled(`${postPage}-itineraries-title`),
  [`${prefix}-post-guides`]: titled(`${postPage}-guides-title`),
  [`${prefix}-guides`]: "#handbook",
  [`${prefix}-faqs`]: titled("faq-title"),
  [`${prefix}-nearby`]: titled("nearby-title"),
  [`${prefix}-why`]: titled("why-title"),
  [`${prefix}-links`]: "end",
});

/** Which part of its page each section edits, for the live preview beside the form. */
const PREVIEW_TARGETS: Record<string, string> = {
  // Main page.
  hero: "top",
  statement: titled("must-title"),
  ways: titled("ways-title"),
  "top-tours": titled("popular-title"),
  places: "#attractions",
  "things-row": "#things-to-do",
  facts: titled("facts-title"),
  info: titled("info-title"),
  "main-post-itineraries": titled("overview-itineraries-title"),
  "main-post-guides": titled("overview-guides-title"),
  guides: "#handbook",
  "cabs-row": "#cabs",
  reviews: "#reviews",
  faqs: titled("faq-title"),
  nearby: titled("nearby-title"),
  why: titled("why-title"),
  links: "end",
  // Tours page.
  ...sharedTargets("tp", "tours"),
  "tp-popular": titled("popular-title"),
  "tour-themes": "#tours",
  tours: "#tours",
  interlude: "#tours",
  "tp-things": "#experiences",
  "tp-attractions": "#attractions",
  "tp-recommended": titled("recommended-title"),
  // Things to do page.
  ...sharedTargets("th", "experiences"),
  "things-top": "#top-exp-title",
  "experience-themes": "#all",
  "things-cards": "#all",
  "th-interlude": "#all",
  "th-popular": "#pop-title",
  "th-attractions": "#attractions",
  "things-recommended": "#rec-title",
  // Attractions page.
  ...sharedTargets("ap", "attractions"),
  "ap-things": "#top-exp-title",
  "ap-popular": "#pop-title",
  attractions: "#places",
  "ap-more-tours": "#more-title",
  // Cabs page.
  ...sharedTargets("cp", "cabs"),
  "cp-book": "#book",
  cabs: titled("routes-cab-title"),
  "cp-outstation": "#routes-title",
  "cp-packages": "#pk-title",
  // Theme pages.
  "theme-pages": "top",
  "experience-theme-pages": "top",
  "places-theme-pages": "top",
};

const NAMES: Record<string, string> = {
  statement: "Must-visit line", statementImages: "Must-visit photo", hero: "Top of the page", tagline: "Tagline", intro: "Intro text", place: "Place", video: "Film", poster: "Film poster",
  id: "Id",
  days: "Days", from: "From",
  interlude: "Box between tours", cta: "Button text", attractions: "Attraction", stops: "Stops", details: "Page details", about: "About",
  themes: "Themes", cabs: "Cab card", fare: "Fare", tour: "Tour taken", info: "Travel info", bestTime: "Best time to visit", seasons: "Season",
  months: "Month", verdict: "Verdict", reach: "How to reach", mode: "Way", weather: "Weather", note: "Note", tabTitles: "Tab titles", month: "Month", high: "High",
  low: "Low", rain: "Rain", itineraries: "Itinerary", plan: "Day", places: "Places", quickFacts: "Quick fact", value: "Value",
  facts: "Good-to-know fact", why: "Reason", callback: "Callback box", attractionsPage: "Attractions page", toursPage: "Tours page", thingsPage: "Things to do page",
  headings: "Section title", mustVisit: "Must-visit", ways: "Ways to explore", links: "Explore links", moreLinks: "Explore section", groups: "Link block",
  labels: "Labels", sectionLabels: "Section label",
  cover: "Cover photo", tours: "Tour", things: "Thing to do", guides: "Guide", tag: "Tag", minutes: "Minutes", excerpt: "Excerpt", nearby: "Related destination",
};

/** A draft needs only its name and address. */
const checkDraft = (data: Destination) => {
  const checked = checkDestinationDraft(data);
  return checked.ok ? null : checked.fields;
};
/** Copies for the live site's older code; each has its own form, or none any more. */
const NOT_HERE = ["attractions", "cabs"] as const;

const check = (data: Destination) => {
  const checked = checkDestination(data);
  return checked.ok ? null : checked.fields;
};


export function DestinationEditor({
  initial,
  canEdit,
  tours,
  experiences,
  cabPages,
  labels,
  blogPosts,
  attractionRecords,
  linkPages,
  themePages,
  experienceThemePages,
  attractionThemePages,
  rowChoices,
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
  /** Every label (Admin → Labels), for the sections' choice and the attractions' ticks. */
  labels: Label[];
  /** Every blog post (drafts too, marked), for the itineraries and travel guides rows. */
  blogPosts: BlogRowOption[];
  /** This destination's attraction records (Admin → Attractions, drafts too), for their Edit links. */
  attractionRecords: AttractionRecord[];
  /** Every page a link can open (Explore links, Nearby cards), picked by search (17 Dec 2026). */
  linkPages: LinkablePage[];
  /** The themes that have a page here (published Tours page tours carry them), for the Theme pages tab. */
  themePages: ThemePageChoice[];
  /** The experience themes that have a page here (published Things to do cards carry them), 19 Dec 2026. */
  experienceThemePages: ExperienceThemePageChoice[];
  /** The attraction themes its published attractions have, for the places theme pages (21 Dec 2026). */
  attractionThemePages: AttractionThemePageChoice[];
  /** What the Attractions page rows can pick by search: published tours, experiences, attractions (21 Dec 2026). */
  rowChoices: { choices: RowChoice[]; destinations: { value: string; label: string }[] };
}) {
  // The live preview's theme page before one is picked with its button: the section's first.
  const firstTheme: Record<string, string | undefined> = { "theme-pages": themePages[0]?.id, "experience-theme-pages": experienceThemePages[0]?.id, "places-theme-pages": attractionThemePages[0]?.id };
  const livePreview: LivePreviewConfig<Destination> = {
    kind: "destination",
    targets: PREVIEW_TARGETS,
    // A new destination gets its address when it is added.
    prepare: (d) => (d.slug ? d : { ...d, slug: "new-destination" }),
    pageOf: (tab, section, chosen) => {
      if (tab !== "themes") return tab === "settings" ? undefined : tab;
      const theme = chosen[section] ?? firstTheme[section];
      return theme && THEME_PREVIEW[section] ? `${THEME_PREVIEW[section]}:${theme}` : undefined;
    },
  };
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<Destination>
      bodyKey="destination"
      api={`${ADMIN_API}/destinations/`}
      adminPath={ADMIN_PATHS.destinations}
      publicPath={destinationPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.destination }}
      blank={blankDestination}
      check={check}
      checkDraft={checkDraft}
      goodToAdd={destinationGoodToAdd}
      notHere={NOT_HERE}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
      gaps={GAPS}
      livePreview={livePreview}
    >
      {({ data, isNew }) => {
        // What each main-page section will show: the picked items carrying the label chosen for it.
        const labelOptions = labels.map((l) => ({ value: l.id, label: l.name }));
        const sections = data.sectionLabels ?? { tours: POPULAR, attractions: POPULAR, things: RECOMMENDED, recommended: RECOMMENDED };
        const nameOf = (id: string) => labels.find((l) => l.id === id)?.name ?? "Popular";
        // The Attractions page's standard row titles, shown greyed in its title boxes.
        const rowStandard = attractionRowStandard(data.name || "…");
        // The Cabs page's standard section titles, shown greyed in its title boxes (16 Dec 2026).
        const cabStandard = cabRowStandard(data.name || "…");
        // "Top attractions" on the Tours and Things to do pages: each page's own label choice.
        const attractionsRow = (key: "toursAttractions" | "thingsAttractions") => {
          const chosen = sections[key] ?? POPULAR;
          const page = key === "toursAttractions" ? "tours" : "things";
          // Only the attractions that tick this page in their own editor (16 Dec 2026).
          const ticking = data.attractions.filter((a) => (a.pages ?? []).includes(page));
          const labelled = ticking.filter((a) => (a.labels ?? []).includes(chosen));
          // The row shows at most 20 (the first 20 in the Attractions tab's order).
          const shown = labelled.slice(0, TOP_ATTRACTIONS_MAX);
          const field = key === "toursAttractions" ? "toursPage" : "thingsPage";
          return (
            <AutoCard
              id={field === "toursPage" ? "tp-attractions" : "th-attractions"}
              title="Top attractions"
              text={`The “Top attractions in …” row: the attractions that tick “${page === "tours" ? "Tours page" : "Things to do page"}” and are labelled “${nameOf(chosen)}” (${labelled.length} of ${data.attractions.length} now), in the order set on the Attractions page tab, up to ${TOP_ATTRACTIONS_MAX}${labelled.length > TOP_ATTRACTIONS_MAX ? ` (only the first ${TOP_ATTRACTIONS_MAX} show)` : ""}. With none, the row is hidden. Tick the page and labels on each attraction in Admin → Attractions (its Settings tab). Its title follows the label unless you type one.`}
              tab="attractions"
              button="Edit attractions"
            >
              <Select path={["sectionLabels", key]} label="Show attractions labelled" options={labelOptions} hint="Only this page. The main page's “Places to visit” and the other page have their own choice." />
              {/* Both pages' rows, like Popular tours: their own title and what they show (15 Dec 2026). */}
              <PageHeading path={[field, "attractionsTitle"]} standard={toursAttractionsStandard(data.name || "…", labelOf(chosen))} />
              <RowPreview items={shown.map((a) => ({ key: a.slug || a.name, title: a.name || "New attraction" }))} empty="No attraction here has this label yet." />
            </AutoCard>
          );
        };
        // The tours and experiences that tick this destination (drafts too, marked), on the
        // page(s) their "Show on" ticks, as the website will order them: the arranged order,
        // unarranged ones first (14 Dec 2026; three pages since 16 Dec 2026).
        const ticks = (o: PickOption) => Boolean(data.slug) && o.destinations.includes(data.slug);
        type Ticked = PickOption & { kind: "tour" | "experience" };
        const mine: Ticked[] = [...tours.filter(ticks).map((t) => ({ ...t, kind: "tour" as const })), ...experiences.filter(ticks).map((e) => ({ ...e, kind: "experience" as const }))];
        const pageName = { tours: "Tours", things: "Things to do", attractions: "Attractions" } as const;
        const item = (o: Ticked, key: string, kindNote: boolean, list: "tours" | "things"): ArrangeItem & { option: Ticked } => {
          // The Attractions page no longer takes ticks (its rows are picked there, 21 Dec 2026).
          const others = o.pages.filter((p) => p !== list && p !== "attractions").map((p) => pageName[p]);
          return {
          key,
          title: o.title,
          note: [kindNote ? o.kind : "", o.duration, others.length ? `also on ${others.join(" and ")}` : "", o.draft ? "draft, not shown until published" : ""].filter(Boolean).join(" · "),
          href: `${o.kind === "tour" ? ADMIN_PATHS.tours : ADMIN_PATHS.experiences}${o.id}/`,
          createdAt: o.createdAt,
          option: o,
          };
        };
        // Tours page keys are addresses (tours and experiences share them); Things to do: "kind:slug".
        const tourItems = mine.filter((o) => o.pages.includes("tours")).map((o) => item(o, o.slug, o.kind === "experience", "tours"));
        const thingItems = mine.filter((o) => o.pages.includes("things")).map((o) => item(o, `${o.kind}:${o.slug}`, true, "things"));
        const liveTours = arrange(tourItems, data.tourOrder ?? []).filter((i) => !i.option.draft);
        // "Top tours" takes every tour and experience here with its label, whichever page it's on.
        const topTours = mine.filter((o) => !o.draft && o.labels.includes(sections.tours)).length;
        // The Tours page's row under the photo: its own label (15 Dec 2026), as the website
        // orders it: those on the Tours page in its order, then the rest in the Things to do order.
        const toursPopularLabel = data.sectionLabels?.toursPopular ?? POPULAR;
        const popularFor = (label: string) =>
          [...liveTours, ...arrange(thingItems, data.thingOrder ?? []).filter((i) => !i.option.draft)].filter(
            (i, n, all) => i.option.labels.includes(label) && all.findIndex((j) => j.option.slug === i.option.slug && j.option.kind === i.option.kind) === n,
          );
        const popularRow = popularFor(toursPopularLabel);
        // The Things to do page's "Popular … tours" row: its own label (15 Dec 2026), the same order.
        const thingsToursLabel = data.sectionLabels?.thingsTours ?? data.sectionLabels?.tours ?? POPULAR;
        const thingsToursRow = popularFor(thingsToursLabel);
        const liveMine = mine.filter((o) => !o.draft).length;
        const topAttractions = data.attractions.filter((a) => (a.labels ?? []).includes(sections.attractions)).length;
        const liveThings = thingItems.filter((i) => !i.option.draft);
        const topThings = liveThings.filter((i) => i.option.labels.includes(sections.things)).length;
        // The Tours page's "Top … experiences" row: its own label (15 Dec 2026), in the Things to do order.
        const toursThingsLabel = data.sectionLabels?.toursThings ?? data.sectionLabels?.topThings ?? TOP_RATED;
        const toursThingsRow = arrange(thingItems, data.thingOrder ?? []).filter((i) => !i.option.draft && i.option.labels.includes(toursThingsLabel));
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
          const where = key === "topThings" ? "The “Top … experiences” row (only this page: the Tours and Attractions pages have their own choice)" : "The “Recommended things to do in …” row near the bottom";
          return (
            <AutoCard
              id={key === "topThings" ? "things-top" : "things-recommended"}
              title={key === "topThings" ? "Top experiences" : "Recommended things to do"}
              text={`${where}: the things to do on this page labelled “${nameOf(chosen)}”, in this page's order (${count} of ${liveThings.length} now). With none, the row is hidden. Labels are ticked in each experience's or tour's own editor, or for many at once on Admin → Labels.`}
            >
              <Select path={["sectionLabels", key]} label="Show things to do labelled" options={labelOptions} hint="A label is shared: an experience with it shows in this row on every destination it ticks." />
              {/* The row under the photo, like Popular tours on the Tours page: its own title and what it shows. */}
              {key === "topThings" ? (
                <>
                  <PageHeading path={["thingsPage", "topTitle"]} standard={toursThingsStandard(data.name || "…", labelOf(chosen))} />
                  <RowPreview
                    items={liveThings.filter((i) => i.option.labels.includes(chosen)).map((i) => ({ key: i.key, title: i.title, note: i.option.kind === "tour" ? "tour" : undefined, href: i.href }))}
                    empty="No published thing to do here has this label yet."
                  />
                </>
              ) : null}
            </AutoCard>
          );
        };
        return (
          <>
            {/* ------------------------------------------------ Main page */}

            <EditorSectionCard id="hero" title="Top of the page" text="The big photos with the name and tagline over them, and the row of quick facts just under them.">
              <Text path={["name"]} label="Name" wide hint="e.g. “Meghalaya”. Shown huge at the top and in menus." />
              <Text path={["hero", "tagline"]} label="Tagline" wide hint="The short line under the name. Also on the destination's card on the Destinations page." />
              <PhotoList
                path={["hero", "images"]}
                label="Big photos behind the title"
                hint="They take turns behind the title at the top of this destination's pages, about every 6 seconds. Photo 1 is also the destination's card photo and the picture shown when the page is shared. At least 3."
                min={3}
                caption={{ key: "place", hint: "e.g. “Umngot River · Dawki”." }}
              />
              <Optional path={["hero", "video"]} label="Has a background film" make={() => ({ src: "", poster: "" })}>
                <FilmField path={["hero", "video", "src"]} />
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
              <PhotoList
                path={["statementImages"]}
                label="Photos around the line"
                hint="Up to 4. On computers they float around the line, in this order: top left, top right, bottom left, bottom right. On phones they're a row under it."
                max={4}
              />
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
              text={`The tours and experiences of this destination labelled “${nameOf(sections.tours)}”, whichever page they show on: ${topTours} of ${liveMine} now. (The Tours and Attractions pages have their own choice.) Labels are ticked in each tour's or experience's own editor.`}
              tab="tours"
              button="Edit tours"
            >
              {title("tours")}
              <Select path={["sectionLabels", "tours"]} label="Show tours labelled" options={labelOptions} hint="Only this page: the Tours and Attractions pages have their own choice. Labels are made on Admin → Labels." />
            </AutoCard>
            <AutoCard
              id="places"
              title="Places to visit"
              text={`The attractions labelled “${nameOf(sections.attractions)}”: ${topAttractions} of ${data.attractions.length} now. Tick labels on each attraction in Admin → Attractions (its Settings tab).`}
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

            <EditorSectionCard id="info" title="Essential travel information" text="The three tabs on the page: Best time to visit, How to reach and Weather (each tab's title can be changed below). Also shows on the Tours, Things to do and Attractions pages, unless that page has its own.">
              {title("info")}
              <TravelInfoFields path={["info"]} label="Show travel information" />
            </EditorSectionCard>

            <PostRowCards page="overview" idPrefix="main" name={data.name} slug={data.slug} posts={blogPosts} />

            <EditorSectionCard id="guides" title="Travel guides" text="The guide cards (the handbook). Also shows on the other pages, unless that page has its own.">
              {title("guides")}
              <GuideFields path={["guides"]} />
            </EditorSectionCard>

            <AutoCard id="cabs-row" title="Cabs" text={`The cab cards from the Cabs page tab (${cabPages.filter((o) => !o.draft && o.destinations.includes(data.slug)).length} now).`} tab="cabs" button="Edit cabs">
              {title("cabs")}
            </AutoCard>

            <EditorSectionCard id="reviews" title="Reviews" text="The review cards fill themselves from Admin → Reviews, newest first.">
              {title("reviews")}
              <HubReviewsNote shows="every tour and experience that ticks this destination" also="The Attractions page shows the same reviews. The Cabs page shows only cab and taxi reviews." />
            </EditorSectionCard>

            <EditorSectionCard id="faqs" title="Questions (FAQs)" text="Also used on the other pages, unless that page has its own questions.">
              {title("faqs")}
              <FaqList path={["faqs"]} />
              <CallbackFields path={["callback"]} />
            </EditorSectionCard>

            <EditorSectionCard id="nearby" title="Related destinations" text="The “Popular related destinations” cards. Each opens another destination and shows its first big photo. With no destination picked, the section is hidden.">
              {title("nearby")}
              <NearbyFields path={["nearby"]} destinationsOnly />
            </EditorSectionCard>

            <EditorSectionCard id="why" title="Why choose us" text="The reasons near the bottom of the page.">
              {title("why")}
              <ReasonFields path={["why"]} />
            </EditorSectionCard>

            <EditorSectionCard id="links" title="Explore links" text="The blocks of links at the very bottom: this section, then any more sections added below, in order.">
              {title("links")}
              <LinkBlockFields path={["tagGroups"]} />
              <MoreLinkSections path={["moreLinks"]} />
            </EditorSectionCard>

            {/* ------------------------------------------------ Tours page */}

            <SubPageTop kind="tours" name={data.name} tagline={data.hero?.tagline} />

            <SubPagePhotoCard kind="tours" hasPhoto={Boolean(data.toursPage?.photo)} firstPlace={data.hero?.images?.[0]?.place} />

            <AutoCard
              id="tp-popular"
              title="Popular tours"
              text={`The row right under the photo: the tours and experiences of this destination labelled “${nameOf(toursPopularLabel)}”, whichever page they show on (${popularRow.length} now). Its label is its own: the main page's Top tours row doesn't change it. With none, the row is hidden. Its title follows the label unless you type one.`}
            >
              <Select path={["sectionLabels", "toursPopular"]} label="Show tours labelled" options={labelOptions} hint="e.g. “New” for a row of new tours. Labels are ticked in each tour's or experience's own editor, or for many at once on Admin → Labels." />
              <PageHeading path={["toursPage", "popularTitle"]} standard={popularToursStandard(data.name || "…", labelOf(toursPopularLabel))} />
              {popularRow.length ? (
                <ol className="flex flex-col divide-y divide-ink/10 rounded-xl border border-ink/10 sm:col-span-2">
                  {popularRow.map((i, n) => (
                    <li key={`${i.option.kind}:${i.option.slug}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.92rem]">
                      <span>
                        <span className="mr-2 font-mono text-[0.8rem] text-moss tabular-nums">{n + 1}</span>
                        {i.title}
                        {i.option.kind === "experience" ? <span className="ml-2 text-[0.8rem] text-moss">experience</span> : null}
                      </span>
                      <a href={i.href} className="shrink-0 text-[0.85rem] font-medium text-river underline underline-offset-4">
                        Edit
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">No published tour or experience here has this label yet.</p>
              )}
            </AutoCard>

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

            <AutoCard
              id="tp-things"
              title="Top experiences"
              text={`The “Top … experiences” row after the tours: the things to do of this destination labelled “${nameOf(toursThingsLabel)}” (${toursThingsRow.length} of ${liveThings.length} now), in the Things to do page tab's order. Its label is its own: the Things to do page's row doesn't change it. With none, the row is hidden. Its title follows the label unless you type one.`}
              tab="things"
              button="Edit things to do"
            >
              <Select path={["sectionLabels", "toursThings"]} label="Show things to do labelled" options={labelOptions} hint="e.g. “New” for a row of new experiences. Labels are ticked in each experience's or tour's own editor, or for many at once on Admin → Labels." />
              <PageHeading path={["toursPage", "thingsTitle"]} standard={toursThingsStandard(data.name || "…", labelOf(toursThingsLabel))} />
              <RowPreview
                items={toursThingsRow.map((i) => ({ key: i.key, title: i.title, note: i.option.kind === "tour" ? "tour" : undefined, href: i.href }))}
                empty="No published thing to do here has this label yet."
              />
            </AutoCard>

            {attractionsRow("toursAttractions")}

            <SubPageCards kind="tours" name={data.name} postRows={<PostRowCards page="tours" idPrefix="tp" name={data.name} slug={data.slug} posts={blogPosts} />}>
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

            <SubPagePhotoCard kind="things" hasPhoto={Boolean(data.thingsPage?.photo)} />

            {thingsRow("topThings")}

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

            <EditorSectionCard id="th-interlude" title="Box between the things to do" text="The dark box shown after the first few cards. Leave it off for no box.">
              <Optional path={["thingsPage", "interlude"]} label="Show a box between the cards" make={() => ({ title: "", text: "", cta: "" })}>
                <Text path={["thingsPage", "interlude", "title"]} label="Heading" wide />
                <LongText path={["thingsPage", "interlude", "text"]} label="Text" rows={2} />
                <Text path={["thingsPage", "interlude", "cta"]} label="Button text" />
              </Optional>
            </EditorSectionCard>

            <AutoCard
              id="th-popular"
              title="Popular tours"
              text={`The “Popular … tours” row after the cards: the tours and experiences of this destination labelled “${nameOf(thingsToursLabel)}”, whichever page they show on (${thingsToursRow.length} now). Its label is its own: the main page's Top tours row doesn't change it. With none, the row is hidden. Its title follows the label unless you type one.`}
            >
              <Select path={["sectionLabels", "thingsTours"]} label="Show tours labelled" options={labelOptions} hint="e.g. “New” for a row of new tours. Labels are ticked in each tour's or experience's own editor, or for many at once on Admin → Labels." />
              <PageHeading path={["thingsPage", "toursTitle"]} standard={popularToursStandard(data.name || "…", labelOf(thingsToursLabel))} />
              <RowPreview
                items={thingsToursRow.map((i) => ({ key: `${i.option.kind}:${i.option.slug}`, title: i.title, note: i.option.kind === "experience" ? "experience" : undefined, href: i.href }))}
                empty="No published tour or experience here has this label yet."
              />
            </AutoCard>

            {attractionsRow("thingsAttractions")}

            <SubPageCards kind="things" name={data.name} postRows={<PostRowCards page="experiences" idPrefix="th" name={data.name} slug={data.slug} posts={blogPosts} />}>
              {thingsRow("recommendedThings")}
            </SubPageCards>

            {/* ------------------------------------------------ Attractions page */}

            <SubPageTop kind="attractions" name={data.name} tagline={data.hero?.tagline} attractions={data.attractions.length} />

            <SubPagePhotoCard kind="attractions" hasPhoto={Boolean(data.attractionsPage?.photo)} />

{/* The two rows under the photo, picked by search (client decisions, 21 Dec 2026). */}
            <EditorSectionCard
              id="ap-things"
              title="Top experiences"
              text="The first row under the photo. Find tours, experiences or attractions with the search and add them; the row shows exactly these, in this order. With none, the row is hidden."
            >
              <PageHeading path={["attractionsPage", "rows", "topThings"]} standard={rowStandard.topThings} />
              <RowCardsPicker path={["attractionsPage", "picks", "topThings"]} label="Cards in this row" choices={rowChoices.choices} destinations={rowChoices.destinations} destination={data.slug} />
            </EditorSectionCard>

            <EditorSectionCard
              id="ap-popular"
              title="Popular tours"
              text="The second row under the photo. Find tours, experiences or attractions with the search and add them; the row shows exactly these, in this order. With none, the row is hidden."
            >
              <PageHeading path={["attractionsPage", "rows", "popular"]} standard={rowStandard.popular} />
              <RowCardsPicker path={["attractionsPage", "picks", "popular"]} label="Cards in this row" choices={rowChoices.choices} destinations={rowChoices.destinations} destination={data.slug} />
            </EditorSectionCard>

            <EditorSectionCard
              id="attractions"
              title="Attractions"
              text="Each attraction has its own page at /destinations/<address>/attractions/<its address>/ and is edited on Admin → Attractions. Here you only arrange their order, which is the order on every page of this destination (“Places to visit”, “Top attractions”, the Attractions page). New ones show first until arranged."
            >
              <PageHeading path={["attractionsPage", "rows", "places"]} standard={rowStandard.places} />
              <EditorSubsection title="On each attraction's own page" text="Two titles that show on every attraction's page. “Tours and experiences that visit …” names each attraction, so it stays automatic.">
                <PageHeading path={["attractionsPage", "rows", "morePlaces"]} standard={rowStandard.morePlaces} />
                <PageHeading path={["attractionsPage", "rows", "placeFaqs"]} standard={rowStandard.placeFaqs} />
              </EditorSubsection>
              {/* Attractions are their own records since 16 Dec 2026: edited on Admin → Attractions, arranged here. */}
              <ArrangeList
                path={["attractionOrder"]}
                label="Attractions"
                items={attractionRecords.map((r) => ({
                  key: r.slug,
                  title: r.name,
                  note: [r.place, r.status === "draft" ? "draft, not shown until published" : ""].filter(Boolean).join(" · "),
                  href: `${ADMIN_PATHS.attractions}${r.id}/`,
                  createdAt: r.createdAt,
                }))}
                empty={data.slug ? "No attraction belongs to this destination yet. Add one on Admin → Attractions." : "Save this destination first; then add its attractions on Admin → Attractions."}
              />
              {canEdit ? (
                <a href={`${ADMIN_PATHS.attractions}new/`} className="self-start text-[0.9rem] font-medium text-river underline underline-offset-4 sm:col-span-2">
                  Add an attraction on Admin → Attractions
                </a>
              ) : null}
            </EditorSectionCard>

            <PostRowCards page="attractions" idPrefix="ap" name={data.name} slug={data.slug} posts={blogPosts} legacyItinerariesTitle={data.attractionsPage.rows.itineraries} />

            <SubPageCards kind="attractions" name={data.name}>
              <EditorSectionCard
                id="ap-more-tours"
                title="More tours"
                text="The “More … tours” row near the bottom. Find tours, experiences or attractions with the search and add them; the row shows exactly these, in this order. With none, the row is hidden."
              >
                <PageHeading path={["attractionsPage", "rows", "moreTours"]} standard={rowStandard.moreTours} />
                <RowCardsPicker path={["attractionsPage", "picks", "moreTours"]} label="Cards in this row" choices={rowChoices.choices} destinations={rowChoices.destinations} destination={data.slug} />
              </EditorSectionCard>
            </SubPageCards>

            {/* ------------------------------------------------ Cabs page */}

            <SubPageTop kind="cabs" name={data.name} tagline={data.hero?.tagline} />

            <SubPagePhotoCard kind="cabs" hasPhoto={Boolean(data.cabsPage?.photo)} />

            <EditorSectionCard id="cp-book" title="Booking box" text="The booking form (Outstation, Sightseeing, Airport, Hourly). Only its title is set here.">
              <PageHeading path={["cabsPage", "rows", "book"]} standard={cabStandard.book} />
            </EditorSectionCard>

            <EditorSectionCard
              id="cabs"
              title="Cab routes"
              text={
                <p>
                  The cab cards fill themselves: every published cab page that ticks this destination (in its own editor, Cab pages → Where this cab shows). Here you only set the title and the order, which is also the order of the Cabs row on the main page; to add or remove a cab, change that cab page. The title and photo come from the cab page and the price from Cab fares. The filter chips above the cards are the trip types its cabs tick (from Admin → Themes).
                </p>
              }
            >
              <PageHeading path={["cabsPage", "rows", "cabs"]} standard={cabStandard.cabs} />
              <ArrangeList path={["cabOrder"]} label="Cabs" items={cabItems(cabPages, data.slug)} empty="No published cab page ticks this destination yet. Tick it on a cab page (Cab pages → Where this cab shows)." />
              {draftCabs(cabPages, data.slug)}
            </EditorSectionCard>

            <EditorSectionCard id="cp-outstation" title="Popular outstation routes" text="Filled in automatically: the outstation routes in Cab fares that tick this destination (Cab fares → Routes → Where this route shows). Only the title is set here.">
              <PageHeading path={["cabsPage", "rows", "outstation"]} standard={cabStandard.outstation} />
            </EditorSectionCard>

            <EditorSectionCard id="cp-packages" title="Sightseeing taxi packages" text="Filled in automatically: the sightseeing packages that tick this destination (Taxi packages → Where it's listed). Only the title is set here.">
              <PageHeading path={["cabsPage", "rows", "packages"]} standard={cabStandard.packages} />
            </EditorSectionCard>

            <EditorSectionCard id="cp-transfers" title="Airport transfers & hourly" text="Filled in automatically from Cab fares: the airport transfers and hourly-rental cities that tick this destination. Only their titles are set here.">
              <PageHeading path={["cabsPage", "rows", "transfers"]} standard={cabStandard.transfers} hint="The airport transfers list." />
              <PageHeading path={["cabsPage", "rows", "hourly"]} standard={cabStandard.hourly} hint="The hourly rentals list." />
            </EditorSectionCard>

            <SubPageCards kind="cabs" name={data.name} />

            {/* ------------------------------------------------ Theme pages (19 Dec 2026) */}

            <ThemePagesCard kind="tours" choices={themePages.map((c) => ({ id: c.id, name: c.name, title: c.title, count: c.tours }))} slug={data.slug} tagline={data.toursPage?.tagline || data.hero.tagline} />
            <ThemePagesCard kind="things" choices={experienceThemePages.map((c) => ({ id: c.id, name: c.name, title: c.title, count: c.things }))} slug={data.slug} tagline={data.thingsPage?.tagline || data.hero.tagline} />
            <ThemePagesCard kind="places" choices={attractionThemePages.map((c) => ({ id: c.id, name: c.name, title: c.title, count: c.places }))} slug={data.slug} tagline={data.attractionsPage?.tagline || data.hero.tagline} />

            {/* ------------------------------------------------ Settings */}

            <EditorSectionCard id="address" title="Page address">
              {isNew ? (
                <CodedAddress path={["slug"]} titlePath={["name"]} folder="/destinations/" kind="destination" />
              ) : (
                <p className="text-[0.9rem] text-moss sm:col-span-2">
                  Address: <span className="font-mono text-ink">/destinations/{data.slug}/</span> (fixed)
                </p>
              )}
            </EditorSectionCard>

            <EditorSectionCard id="seo" title="Search engines" text="What Google shows for the destination's main page.">
              <Text path={["seo", "title"]} label="Page title" wide maxLength={60} hint="About 60 characters at most." />
              <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
              <SharePhotoField path={["seo", "image"]} fallback="it uses the first big photo at the top of the main page. The Cabs page, and the Tours, Things to do and Attractions pages without their own, use this one too" />
            </EditorSectionCard>
          </>
        );
      }}
    </ContentEditor>
    </LinkPagesProvider>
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
        <TabTitle path={[...path, "tabTitles", "bestTime"]} standard={TRAVEL_TAB_TITLES.bestTime} />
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
        <TabTitle path={[...path, "tabTitles", "reach"]} standard={TRAVEL_TAB_TITLES.reach} />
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
        <TabTitle path={[...path, "tabTitles", "weather"]} standard={TRAVEL_TAB_TITLES.weather} />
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

/**
 * Where the typed review cards used to be (15 Dec 2026): which reviews the page shows. Each
 * is written once in Admin → Reviews; a general review there ticks the destinations it is for.
 */
function HubReviewsNote({ shows, also, general = true }: { shows: string; also?: string; general?: boolean }) {
  return (
    <div className="flex flex-col gap-2 text-[0.95rem] sm:col-span-2">
      <p>
        Shows the reviews of {shows}{general ? ", plus the general reviews that tick this destination" : ""}.{also ? ` ${also}` : ""}
      </p>
      <p className="text-[0.88rem] text-moss">
        To add, change or hide one, go to{" "}
        <a href={ADMIN_PATHS.reviews} className="font-medium text-river underline underline-offset-4">
          Admin → Reviews
        </a>
        .
      </p>
    </div>
  );
}

/**
 * Related destinations cards. Each shows the photo of the page it opens (18 Dec 2026). The main
 * page's cards open destinations only; a sub-page's cards can open any page.
 */
function NearbyFields({ path, destinationsOnly = false }: { path: Path; destinationsOnly?: boolean }) {
  return (
    <List path={path} label="Destinations" make={() => ({ name: "", text: "", href: "" })} addLabel="Add destination" title={(n: { name: string }) => n.name || "New destination"}>
      {(p) => (
        <>
          <Text path={[...p, "name"]} label="Name" />
          {destinationsOnly ? (
            <PageLinkPicker path={[...p, "href"]} label="Opens (the card shows this destination's first big photo)" only={["Destination"]} />
          ) : (
            <PageLinkPicker path={[...p, "href"]} label="Opens (the card shows this page's photo)" />
          )}
          <LongText path={[...p, "text"]} label="Text" rows={2} />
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

/**
 * More "Explore …" sections under the first (client request, 15 Dec 2026): each with its
 * own title ("Explore Delhi") and its own link blocks, shown on the page in this order.
 */
function MoreLinkSections({ path, hint }: { path: Path; hint?: string }) {
  return (
    <EditorSubsection title="More Explore sections" text={`Each one is a section of its own under the one above, with its own title and link blocks, e.g. “Explore Delhi”.${hint ? ` ${hint}` : ""}`}>
      <List
        path={path}
        label="Sections"
        make={() => ({ title: "", groups: [{ title: "", links: [{ label: "", href: "" }] }] })}
        addLabel="Add section"
        title={(s: { title: string }) => s.title || "New section"}
      >
        {(sp) => (
          <>
            <Text path={[...sp, "title"]} label="Section title" wide maxLength={120} hint="The heading over this section's tabs, e.g. “Explore Delhi”." />
            <LinkBlockFields path={[...sp, "groups"]} />
          </>
        )}
      </List>
    </EditorSubsection>
  );
}

/** A block of Explore links. Each link only picks its page: the website shows that page's current title (client decision, 18 Dec 2026). */
function LinkBlockFields({ path }: { path: Path }) {
  const pages = useLinkPages();
  const linkTitle = (l: { href: string }) => pages.find((pg) => pg.href === l.href)?.title ?? (l.href ? l.href : "New link");
  return (
    <List path={path} label="Link blocks" make={() => ({ title: "", links: [{ label: "", href: "" }] })} addLabel="Add link block" title={(g: { title: string }) => g.title || "New link block"}>
      {(p) => (
        <>
          <Text path={[...p, "title"]} label="Heading" wide />
          <List path={[...p, "links"]} label="Links" make={() => ({ label: "", href: "" })} min={1} addLabel="Add link" title={linkTitle}>
            {(lp) => <PageLinkPicker path={[...lp, "href"]} label="Opens (the link shows this page's title)" />}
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
    own("photo", "Background photo", [`${f}.photo`]),
    ...lists.map((s) => ({ ...s, tab })),
    own("reviews", "Reviews", [`${f}.headings.reviews`, `${f}.reviews`]),
    // The Cabs page has no travel information, blog rows or travel guides (16 Dec 2026).
    ...(kind === "cabs" || kind === "things" ? [] : [own("info", "Important information", [`${f}.headings.info`, `${f}.info`])]),
    // The blog rows (16 Dec 2026); the Attractions page lists them after its places instead.
    ...(kind === "tours" || kind === "things"
      ? [
          own("post-itineraries", "Itineraries", [`postRows.${POST_PAGE[kind]}.itinerariesTitle`, `postRows.${POST_PAGE[kind]}.itineraries`]),
          own("post-guides", "Travel guides (blog)", [`postRows.${POST_PAGE[kind]}.guidesTitle`, `postRows.${POST_PAGE[kind]}.guides`]),
        ]
      : []),
    // The Things to do page shows them before its information (30 Dec 2026: the form follows the page).
    ...(kind === "things" ? [own("info", "Important information", [`${f}.headings.info`, `${f}.info`])] : []),
    ...(kind === "cabs" ? [] : [own("guides", "Travel guides", [`${f}.headings.guides`, `${f}.guides`])]),
    ...rows.map((s) => ({ ...s, tab })),
    own("faqs", "Questions (FAQs)", [`${f}.headings.faqs`, `${f}.faqs`, `${f}.callback`]),
    own("nearby", subPageTitles("…", kind).nearby, [`${f}.headings.nearby`, `${f}.nearby`]),
    own("why", "Why choose us", [`${f}.headings.why`, `${f}.why`]),
    own("links", "Explore links", [`${f}.headings.links`, `${f}.tagGroups`, `${f}.moreLinks`]),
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
      <Lines
        path={[f, "intro"]}
        label="Text under the photos"
        paragraphs
        rows={5}
        hint={`The first paragraph shows in full; the rest sit behind “Read more”. ${kind === "cabs" ? "Empty = no text there." : OWN}`}
      />
    </EditorSectionCard>
  );
}

/** "Background photo" on a sub-page tab: optional hero photo replacing the main page's stage. */
function SubPagePhotoCard({ kind, hasPhoto, firstPlace }: { kind: SubPageKind; hasPhoto: boolean; firstPlace?: string }) {
  const { field: f, prefix: p, page } = SUB[kind];
  const text =
    kind === "tours"
      ? "The one photo behind the title at the top of the Tours page and its theme pages (such as …/family-tours/). No film or slideshow here: those stay on the main page."
      : `The one photo behind the title at the top of the ${page}, instead of the main page's photos and film.`;
  return (
    <EditorSectionCard id={`${p}-photo`} title="Background photo" text={text}>
      <Optional path={[f, "photo"]} label="Use its own photo" make={() => ({ src: "", alt: "" })}>
        <ImageFields path={[f, "photo"]} label="Background photo" />
      </Optional>
      {!hasPhoto ? (
        <p className="text-[0.85rem] text-moss sm:col-span-2">
          {kind === "tours"
            ? `Without its own, the page shows the main page's first photo${firstPlace ? ` (${firstPlace})` : ""}.`
            : "Without its own, the page shows the main page's photos and film, as the main page does."}
        </p>
      ) : null}
    </EditorSectionCard>
  );
}

/**
 * The rest of a sub-page tab's own parts, in the page's order. `children` (the row chosen
 * by label) sits between the travel guides and the FAQs, as on the page.
 */
function SubPageCards({ kind, name, postRows, children }: { kind: SubPageKind; name: string; /** The itineraries and travel guides rows' cards, before the guides box. */ postRows?: React.ReactNode; children?: React.ReactNode }) {
  const { field: f, prefix: p, page, same } = SUB[kind];
  const standard = subPageTitles(name || "…", kind);
  const heading = (key: keyof typeof standard) => <PageHeading path={[f, "headings", key]} standard={standard[key]} />;
  return (
    <>
      <EditorSectionCard id={`${p}-reviews`} title="Reviews" text={`The review cards fill themselves from Admin → Reviews, newest first. ${kind === "cabs" ? "With no cab or taxi reviews yet, this section is not on the page, and it never has a rating number." : "The big rating number is the average of the reviews shown on this page."}`}>
        {heading("reviews")}
        <HubReviewsNote
          shows={{ tours: "the tours and experiences on this Tours page", things: "the things to do on this page", attractions: "every tour and experience that ticks this destination", cabs: "the cab pages and taxi packages that tick this destination" }[kind]}
          general={kind !== "cabs"}
          also={kind === "tours" ? "Its theme pages (such as …/family-tours/) show the same reviews." : undefined}
        />
      </EditorSectionCard>

      {/* The Things to do page shows the blog rows before its information. */}
      {kind === "things" ? postRows : null}

      {kind === "cabs" ? null : (
      <EditorSectionCard
        id={`${p}-info`}
        title="Important information"
        text="Best time to visit, How to reach and Weather. Without its own, the page shows the main page's. Or paste your own HTML design in the box below: it then shows instead of these tabs, on this page only."
      >
        {heading("info")}
        <TravelInfoFields path={[f, "info"]} label="Has its own travel information" />
        <LongText
          path={[f, "infoHtml"]}
          label="Custom design (HTML)"
          optional
          rows={10}
          maxLength={100_000}
          hint="Paste HTML with its own <style>, e.g. from a page builder. When filled, it replaces the tabs above under the section title. Scripts don't run, and its styles only affect this box. Use full addresses (https://…) for photos and links. Leave empty to show the tabs."
        />
      </EditorSectionCard>
      )}

      {kind === "things" ? null : postRows}

      {kind === "cabs" ? null : (
      <EditorSectionCard id={`${p}-guides`} title="Travel guides" text={`The guide cards, in the same box as the main page. ${OWN}`}>
        {heading("guides")}
        <GuideFields path={[f, "guides"]} />
      </EditorSectionCard>
      )}

      {children}

      <EditorSectionCard id={`${p}-faqs`} title="Questions (FAQs)" text={`The questions and the “Couldn't find what you're looking for?” box. ${OWN}`}>
        {heading("faqs")}
        <FaqList path={[f, "faqs"]} />
        <CallbackFields path={[f, "callback"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-nearby`} title={standard.nearby} text={`The other destinations' cards, as on the main page. Each shows the photo of the page it opens: a tour's photo, a destination's first big photo… Picking a destination (e.g. Kaziranga) opens ${same} of that destination from here; any other page opens as it is. A card whose page has no photo is hidden. ${OWN}`}>
        {heading("nearby")}
        <NearbyFields path={[f, "nearby"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-why`} title="Why choose us" text={`The reasons near the bottom of the page. ${OWN}`}>
        {heading("why")}
        <ReasonFields path={[f, "why"]} />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-links`} title="Explore links" text={`The blocks of links at the very bottom. ${OWN}`}>
        {heading("links")}
        <LinkBlockFields path={[f, "tagGroups"]} />
        <MoreLinkSections path={[f, "moreLinks"]} hint="Without its own, the page shows the main page's more sections." />
      </EditorSectionCard>

      <EditorSectionCard id={`${p}-seo`} title="Search engines" text={`What Google shows for the ${page}.`}>
        <Text path={[f, "seo", "title"]} label="Page title" optional wide maxLength={60} placeholder={subPageSeoTitle(name || "…", kind)} hint="Leave empty to use the title shown greyed." />
        <LongText
          path={[f, "seo", "description"]}
          label="Description"
          optional
          rows={3}
          maxLength={160}
          hint={
            kind === "cabs"
              ? `Leave empty to use this page's first intro paragraph, or “${cabsSeoDescription(name || "…")}”`
              : kind !== "tours"
                ? "Leave empty to use this page's first intro paragraph, or the main page's description (Settings tab)."
                : "Leave empty to use the main page's description (Settings tab)."
          }
        />
        <SharePhotoField path={[f, "seo", "image"]} fallback={`it uses the main page's share photo (Settings tab → Search engines)${kind === "tours" ? ". Its theme pages, such as …/family-tours/, use this one too" : ""}`} />
      </EditorSectionCard>
    </>
  );
}

/** A sub-page's own title for a section; empty = the standard one, shown greyed. */
/** A travel information tab's title: empty shows the standard one, greyed here. */
function TabTitle({ path, standard }: { path: Path; standard: string }) {
  return <Text path={path} label="Tab title" optional wide maxLength={40} placeholder={standard} hint="The button for this tab on the page. Leave empty to show the title shown greyed." />;
}

/** What a label row on the Tours page shows now, numbered in page order (read, never typed). */
function RowPreview({ items, empty }: { items: { key: string; title: string; note?: string; href?: string }[]; empty: string }) {
  if (!items.length) return <p className="text-[0.9rem] text-moss sm:col-span-2">{empty}</p>;
  return (
    <ol className="flex flex-col divide-y divide-ink/10 rounded-xl border border-ink/10 sm:col-span-2">
      {items.map((i, n) => (
        <li key={i.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.92rem]">
          <span>
            <span className="mr-2 font-mono text-[0.8rem] text-moss tabular-nums">{n + 1}</span>
            {i.title}
            {i.note ? <span className="ml-2 text-[0.8rem] text-moss">{i.note}</span> : null}
          </span>
          {i.href ? (
            <a href={i.href} className="shrink-0 text-[0.85rem] font-medium text-river underline underline-offset-4">
              Edit
            </a>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

type AttractionRecord = { id: string; slug: string; name: string; place: string; status: "published" | "draft"; createdAt: string };

function PageHeading({ path, standard, hint }: { path: Path; standard: string; hint?: string }) {
  return <Text path={path} label="Section title" optional wide maxLength={120} placeholder={standard} hint={hint ? `${hint} Leave empty to show the title shown greyed.` : "Leave empty to show the title shown greyed."} />;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * The cabs this destination shows (published cab pages that tick it), for arranging on the Cabs
 * page tab, each with what its card shows and what it is missing (read, never typed).
 */
function cabItems(cabPages: CabPickOption[], slug: string): ArrangeItem[] {
  return cabPages
    .filter((o) => !o.draft && o.destinations.includes(slug))
    .map((o) => ({
      key: o.value,
      title: o.label,
      note: [
        o.fare ? `from ${inr(o.fare.amount)}` : "no price",
        o.places.length ? o.places.join(" → ") : "",
        o.types.length ? o.types.join(", ") : "no type",
        o.image ? "" : "no photo",
      ]
        .filter(Boolean)
        .join(" · "),
      href: `${ADMIN_PATHS.cabPages}${o.id}/`,
      // Cabs not arranged yet show first, A–Z, on the page too.
      createdAt: "",
    }));
}

/** Draft cab pages that tick this destination: not shown until published. */
function draftCabs(cabPages: CabPickOption[], slug: string) {
  const drafts = cabPages.filter((o) => o.draft && o.destinations.includes(slug));
  return drafts.length ? <p className="text-[0.85rem] text-moss sm:col-span-2">Not shown yet (draft cab pages): {drafts.map((o) => o.label.replace(/ \(draft\)$/, "")).join(", ")}.</p> : null;
}

/** The words that differ between the two theme page cards (client request, 19 Dec 2026). */
const THEME_PAGE_KIND = {
  tours: {
    id: "theme-pages",
    title: "Tour theme pages",
    root: "themePages",
    page: "Tours page",
    path: destinationThemePath,
    count: (n: number) => `${n} ${n === 1 ? "tour" : "tours"}`,
    text: "The pages the Tours page's “See all … tours” buttons open, e.g. /destinations/meghalaya/family-tours/. Pick a theme and decide whether it gets its own page; if it does, fill in only what should differ from the automatic page. The tour cards, filter, reviews and numbers fill themselves. A theme gets a button here once a published tour on the Tours page has it.",
    off: "Picking this theme on the Tours page shows its tours there, with “Show more” for the rest. Its page's address opens the Tours page.",
    empty: "No tour theme pages yet: no published tour on this destination's Tours page has a theme. Tick themes on the tours (Admin → Tours → Settings → Where it shows).",
    line: "The line “57 family tours in …, from day trips to …” stays automatic, above this text.",
    cards: "Tour cards",
    cardsText: "The tours with this theme fill themselves. Only the heading above them can be changed.",
    seoTitle: "e.g. “Meghalaya Family Tour Packages”",
    seoText: "“57 Meghalaya family tour packages. Compare prices…”",
  },
  things: {
    id: "experience-theme-pages",
    title: "Experience theme pages",
    root: "experienceThemePages",
    page: "Things to do page",
    path: destinationExperienceThemePath,
    count: (n: number) => `${n} ${n === 1 ? "thing" : "things"} to do`,
    text: "The pages the Things to do page's “See all … experiences” buttons open, e.g. /destinations/meghalaya/adventure-things-to-do/. Pick a theme and decide whether it gets its own page; if it does, fill in only what should differ from the automatic page. The cards, reviews and numbers fill themselves. A theme gets a button here once a published tour or experience on the Things to do page has it as a Things to do theme.",
    off: "Picking this theme on the Things to do page shows its things to do there, with “Show more” for the rest. Its page's address opens the Things to do page.",
    empty: "No experience theme pages yet: nothing published on this destination's Things to do page has a theme. Tick Things to do themes on the tours and experiences (Admin → Tours → Settings → Where it shows).",
    line: "The line “9 adventure experiences in …, run by our own local team.” stays automatic, above this text.",
    cards: "Experience cards",
    cardsText: "The things to do with this theme fill themselves. Only the heading above them can be changed.",
    seoTitle: "e.g. “Adventure Experiences in Meghalaya”",
    seoText: "“9 adventure experiences in Meghalaya. Compare prices…”",
  },
  places: {
    id: "places-theme-pages",
    title: "Places theme pages",
    root: "attractionThemePages",
    page: "Attractions page",
    path: destinationPlacesThemePath,
    count: (n: number) => `${n} ${n === 1 ? "place" : "places"}`,
    text: "The pages the Attractions page's “See all” buttons open, e.g. /destinations/meghalaya/waterfalls-places/ (a theme whose name ends in “places” adds nothing: …/historical-places/). Every one starts without a page: switch it on once its texts are ready. Fill in only what should differ from the automatic page; the place cards, reviews and numbers fill themselves. A theme gets a button here once a published attraction of this destination has it (Admin → Attractions).",
    off: "Picking this theme on the Attractions page shows its places there, with “See more” for the rest. Its page's address opens the Attractions page.",
    empty: "No places theme pages yet: no published attraction of this destination has a theme. Tick themes on the attractions (Admin → Attractions).",
    line: "The line “6 places to visit in … for waterfalls.” stays automatic, above this text.",
    cards: "Place cards",
    cardsText: "The places with this theme fill themselves. Only the heading above them can be changed.",
    seoTitle: "the page title, e.g. “Waterfalls in Meghalaya”",
    seoText: "“6 places to visit in Meghalaya for waterfalls. Timings, entry fees…”",
  },
} as const;

type ThemePageItem = { id: string; name: string; title: string; count: number };

/**
 * The Theme pages tab (client request, 19 Dec 2026): one card for the tour theme pages and one
 * for the experience theme pages, each showing one page at a time, picked with the theme
 * buttons. Every box is optional; empty = what the page shows today (automatic, or its list
 * page's), shown greyed where it is a single line.
 */
function ThemePagesCard({ kind, choices, slug, tagline }: { kind: keyof typeof THEME_PAGE_KIND; choices: ThemePageItem[]; slug: string; tagline: string }) {
  const k = THEME_PAGE_KIND[kind];
  const { data } = useEditor();
  // Whether each theme has its own page ("Give this theme its own page", 21 Dec 2026).
  const pages = (getAt(data, [k.root]) ?? {}) as Record<string, { ownPage?: boolean } | undefined>;
  const own = (id: string) => pages[id]?.ownPage === true;
  const items = choices.map((c) => ({ key: c.id, label: c.name, note: `${k.count(c.count)} · ${own(c.id) ? "own page" : "no page"}` }));
  return (
    <EditorSectionCard id={k.id} title={k.title} text={k.text}>
      <PanelSwitcher
        items={items}
        what="the page for"
        empty={k.empty}
        // The live preview shows the same theme's page.
        onPick={(i) => window.dispatchEvent(new CustomEvent<PreviewChoice>(PREVIEW_CHOICE_EVENT, { detail: { section: k.id, key: items[i]!.key } }))}
      >
        {(item) => {
          const choice = choices.find((c) => c.id === item.key)!;
          const p = [k.root, item.key];
          const gap = (slot: string, note: string) => <AddedGap box path={[...p, "added"]} slots={THEME_PAGE_SLOTS} slot={slot} note={note} />;
          const toggle = (
            <Toggle
              path={[...p, "ownPage"]}
              label="Give this theme its own page"
              hint={`On: a page of its own (${k.path(slug, item.key)}), opened by the “See all” button, with the texts below. Off: no page.`}
            />
          );
          if (!own(item.key)) {
            return (
              <>
                {toggle}
                <p className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">{k.off}</p>
              </>
            );
          }
          return (
            <>
              {toggle}
              <p className="text-[0.88rem] sm:col-span-2">
                <a href={k.path(slug, item.key)} target="_blank" rel="noopener noreferrer" className="font-medium text-river underline underline-offset-4">
                  View the {item.label} page ↗
                </a>
                <span className="text-moss"> (saved changes show there)</span>
              </p>
              <EditorSubsection title="Top of the page" text={`The title over the photo, the line under it, and the text under the numbers. ${k.line}`}>
                <Text path={[...p, "title"]} label="Title" optional wide maxLength={120} placeholder={choice.title} hint="Leave empty to show the title shown greyed." />
                <Text path={[...p, "tagline"]} label="Line under the title" optional wide maxLength={300} placeholder={tagline || `The ${k.page}'s tagline`} hint={`Leave empty to show the ${k.page}'s (shown greyed).`} />
                <Lines path={[...p, "intro"]} label="Text under the numbers" paragraphs rows={5} hint={`The first paragraph shows in full; the rest sit behind “Read more”. Empty = the ${k.page}'s text.`} />
              </EditorSubsection>
              <EditorSubsection title="Background photo" text={`The one photo behind the title. Without its own, the page shows the ${k.page}'s photo.`}>
                <Optional path={[...p, "photo"]} label="Use its own photo" make={() => ({ src: "", alt: "" })}>
                  <ImageFields path={[...p, "photo"]} label="Background photo" />
                </Optional>
              </EditorSubsection>
              {gap("top", "above the cards")}
              <EditorSubsection title={k.cards} text={k.cardsText}>
                <Text path={[...p, "listTitle"]} label="Heading above the cards" optional wide maxLength={120} placeholder={choice.title} hint="Leave empty to repeat the page title (shown greyed)." />
              </EditorSubsection>
              {gap("list", "below the cards, before the reviews")}
              {gap("reviews", "after the reviews")}
              <EditorSubsection title="Questions (FAQs)" text={`Empty = the ${k.page}'s questions. Reviews and the callback box stay the ${k.page}'s.`}>
                <FaqList path={[...p, "faqs"]} />
              </EditorSubsection>
              {gap("faqs", "after the questions")}
              <EditorSubsection title="Search engines" text="What Google shows for this page.">
                <Text path={[...p, "seo", "title"]} label="Page title" optional wide maxLength={60} hint={`Leave empty for the automatic one, ${k.seoTitle}.`} />
                <LongText path={[...p, "seo", "description"]} label="Description" optional rows={3} maxLength={160} hint={`Leave empty for the automatic one: ${k.seoText}.`} />
                <SharePhotoField path={[...p, "seo", "image"]} fallback={`it uses the ${k.page}'s share photo`} />
              </EditorSubsection>
            </>
          );
        }}
      </PanelSwitcher>
    </EditorSectionCard>
  );
}
