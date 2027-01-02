"use client";

/**
 * The cab page edit forms: a /cars/<slug>/ page (CabPageEditor) and the /cars/ page
 * itself (CabIndexEditor). Organized into two tabs ("Page content" in the top-to-bottom
 * order of the live page, and "Settings" for the page address and search-engine metadata).
 */
import { useCallback, useEffect, useRef } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { CARS_LOCATIONS_TITLE, CARS_SECTION_TITLES, cabIndexSchema, type CabIndexPage, type CabLocation, type CarsSectionKey } from "@/content/cabs/schema";
import { cabPath } from "@/content/cabs/slugs";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { SubjectReviews, type SubjectReviewsInfo } from "@/features/reviews/components/subject-reviews";
import { Choices, List, LongText, NumberField, PhotoField, SearchChoices, Select, Text, Toggle, useEditor } from "@/features/admin-shell/components/form-kit";
import type { Theme } from "@/content/themes/schema";
import { ThemePicker } from "@/features/settings/components/theme-picker";
import { unpublishWarning } from "@/features/pages/components/editor/unpublish-warning";
import { cabPageGoodToAdd } from "../../cab-page-missing";
import { checkCabPage, checkCabPageDraft, issueFields } from "../../cab-pages-admin.schema";
import { bookingBoxSchema } from "@/features/cab-booking/cab-fares-admin.schema";
import { boxOfTypes, hasOwnTab, TAB_NAMES, tabOfTypes } from "@/features/cab-booking/trip-type-box";
import type { BoxPlaces } from "@/features/cab-booking/cab-inventory.types";
import { BoxPlaceFields } from "@/features/cab-booking/components/admin/box-places";
import type { AdminCabIndex, AdminCabPage, CabPageForm } from "../../cab-pages-admin.types";
import { LinkSectionsEditor } from "@/features/links/components/link-sections-editor";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { AddedGap, ADDED_NAMES, ADDED_TARGETS, withAdded } from "@/features/sections/components/added-sections-editor";
import { CAB_PAGE_SLOTS, CARS_PAGE_SLOTS } from "../../cab-slots";
import { CabBlocks } from "./cab-blocks";

type Option = { value: string; label: string };

const PAGE_TABS: readonly EditorTab[] = [
  {
    id: "page",
    label: "Page content",
    text: "Sections in the top-to-bottom order of the live page.",
    href: cabPath,
  },
  {
    id: "settings",
    label: "Settings",
    text: "The page address and what search engines show.",
  },
];

const INDEX_TABS: readonly EditorTab[] = [
  {
    id: "page",
    label: "Page content",
    text: "Sections in the top-to-bottom order of /cars/.",
    href: () => "/cars/",
  },
  {
    id: "settings",
    label: "Settings",
    text: "What search engines show for /cars/.",
  },
];

const INDEX_SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "heroImage"] },
  { tab: "page", id: "locations", title: "Cab locations", roots: ["cabLocations", "locationsTitle"] },
  { tab: "page", id: "fares", title: "Booking sections", roots: ["sectionTitles"] },
  { tab: "page", id: "article", title: "Article", roots: ["blocks"] },
  { tab: "page", id: "links", title: "Links", roots: ["linkSections"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
  { tab: "settings", id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
];

/** A cab page also has its URL slug and what its cards on destination pages show. */
const PAGE_SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "heroImage", "cabTypes", "bookingBox"] },
  { tab: "page", id: "fares", title: "Fares and cab options", roots: [] },
  { tab: "page", id: "article", title: "Article", roots: ["blocks"] },
  { tab: "page", id: "links", title: "Links", roots: ["linkSections"] },
  { tab: "page", id: "reviews", title: "Reviews", roots: [] },
  { tab: "page", id: "card", title: "Destination card", roots: ["cardFare"] },
  { tab: "settings", id: "where", title: "Where this cab shows", roots: ["destinations", "locations"] },
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
  { tab: "settings", id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
];

const pageSections = (data: CabPageForm) => withAdded(PAGE_SECTIONS, data.added, CAB_PAGE_SLOTS, { others: "reviews" });
const indexSections = (data: CabIndexPage) => withAdded(INDEX_SECTIONS, data.added, CARS_PAGE_SLOTS);

/** The price the cab price list gives this page's cards, if any (fare-engine.ts cardFare). */
export type CabCardPrice = { fare: number; what: string } | null;

const NAMES: Record<string, string> = {
  ...ADDED_NAMES,
  heroImage: "Hero photo", ogImage: "Share photo", bookingBox: "Cabs search form", tab: "Opens on", dir: "Direction", from: "Pickup filled in", to: "Drop filled in", city: "City filled in", cardFare: "Starting price on cards", destinations: "Destination", cabTypes: "Trip type", locations: "Cab location", cabLocations: "Cab location", locationsTitle: "Locations title", name: "Name", image: "Photo", description: "Description", blocks: "Block", content: "Text", items: "Item", head: "Header row",
  linkSections: "Link section", links: "Link", label: "Name", href: "Page",
  rows: "Row", caption: "Caption", slugs: "Tour", columns: "Column", stops: "Stops", days: "Day", marker: "Marker",
  duration: "Duration", number: "Number", route: "Route", level: "Size",
  sectionTitles: "Section title", outstation: "Popular outstation routes", packages: "Sightseeing taxi packages", transfers: "Airport transfers", hourly: "Hourly rentals",
};

/** Which part of the page each section edits, for the live preview beside the form. */
const PAGE_PREVIEW: LivePreviewConfig<CabPageForm> = {
  kind: "cab-page",
  targets: { hero: "top", fares: '[aria-labelledby="fares-title"]', article: "article", links: "#page-links", reviews: "#reviews", where: '[aria-labelledby="other-cabs-title"]', "taxi-links": "end", ...ADDED_TARGETS },
  // A new page gets its address when it is added.
  prepare: (page) => (page.slug ? page : { ...page, slug: "new-cab-page" }),
};
const INDEX_PREVIEW: LivePreviewConfig<CabIndexPage> = {
  kind: "cars-page",
  targets: { hero: "top", locations: "#cab-locations", fares: '[aria-labelledby="routes-title"]', article: "article", links: "#page-links", "taxi-links": "end", ...ADDED_TARGETS },
};

const blankPage = (): CabPageForm => ({ slug: "", seo: { title: "", description: "", ogImage: null }, title: "", heroImage: null, blocks: [], added: [], linkSections: [], destinations: [], cabTypes: [], locations: [], bookingBox: boxOfTypes([]) });

function SeoSection() {
  return (
    <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
      <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
      <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
      <PhotoField path={["seo", "ogImage"]} label="Share photo" nullable hint="Shown when the link is shared (WhatsApp, Facebook…). Empty uses the hero photo." />
    </EditorSectionCard>
  );
}

/** The "Our Taxi Service" strip above the footer: on unless unticked (21 Dec 2026). */
function TaxiLinksSection() {
  return (
    <EditorSectionCard id="taxi-links" title="Our Taxi Service" text="The row of taxi links just above the footer. Its title and links are the same on every page: Admin → Site settings → Our Taxi Service.">
      <Toggle path={["taxiLinks"]} label="Show “Our Taxi Service” at the bottom of this page" fallback />
    </EditorSectionCard>
  );
}

/** The page's own check (`draft`: only a title and an address are needed), plus its search form's. */
const checkPageAs = (draft: boolean) => (data: CabPageForm) => {
  const checked = (draft ? checkCabPageDraft : checkCabPage)(data);
  const box = bookingBoxSchema.safeParse(data.bookingBox ?? null);
  const errors = {
    ...(checked.ok ? {} : checked.fields),
    ...(box.success ? {} : Object.fromEntries(Object.entries(issueFields(box.error)).map(([k, v]) => [`bookingBox.${k}`, v]))),
  };
  return Object.keys(errors).length ? errors : null;
};
const checkPage = checkPageAs(false);
const checkPageDraft = checkPageAs(true);

export function CabPageEditor({
  initial,
  canEdit,
  tours,
  cardPrice,
  destinations,
  cabTypes,
  locations,
  places,
  route,
  reviews,
  linkPages,
}: {
  initial: AdminCabPage | null;
  canEdit: boolean;
  tours: readonly Option[];
  /** From the cab price list; null when it has no price for this page (or the page is new). */
  cardPrice: CabCardPrice;
  /** Every destination (drafts too, marked), to tick where this cab shows. */
  destinations: Option[];
  /** The Trip types list (Admin → Themes), to tick its types. */
  cabTypes: Theme[];
  /** The /cars/ page's cab locations, to tick where it is listed (19 Dec 2026). */
  locations: readonly { value: string; label: string }[];
  /** The places its search form can open with (Cab inventory). */
  places: BoxPlaces;
  /** The Cab fares route this page belongs to ("Shillong → Dawki"); its search form then opens on it. */
  route: string | null;
  /** This page's reviews, and what the user may do with them. */
  reviews: SubjectReviewsInfo;
  /** Every page a link can open, picked by search. */
  linkPages: readonly LinkablePage[];
}) {
  const hasPrice = cardPrice !== null;
  const hasLocations = locations.length > 0;
  const goodToAdd = useCallback((page: CabPageForm) => cabPageGoodToAdd(page, { hasPrice, hasLocations }), [hasPrice, hasLocations]);
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<CabPageForm>
      bodyKey="page"
      api={`${ADMIN_API}/cab-pages/`}
      adminPath={ADMIN_PATHS.cabPages}
      publicPath={cabPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.page }}
      blank={blankPage}
      check={checkPage}
      checkDraft={checkPageDraft}
      goodToAdd={goodToAdd}
      canEdit={canEdit}
      tabs={PAGE_TABS}
      sections={pageSections}
      names={NAMES}
      livePreview={PAGE_PREVIEW}
      beforeUnpublish={initial ? () => unpublishWarning(`${ADMIN_API}/cab-pages/${initial.id}/links/`) : undefined}
    >
      {({ data, isNew }) => (
        <>
          <EditorSectionCard id="hero" title="Top of the page" text="The dark banner with the title, background photo, and the Cabs search form, and what kind of trip the page is about.">
            <Text path={["title"]} label="Title" wide hint="The big heading on the page (h1), in the breadcrumb, and on destination cab cards." />
            <PhotoField path={["heroImage"]} label="Hero photo" nullable hint="Behind the title, darkened. Also the photo in link previews and on destination cab cards. Empty shows a plain dark panel." />
            <TripTypeFields route={route} types={cabTypes} places={places} />
          </EditorSectionCard>
          <AddedGap slots={CAB_PAGE_SLOTS} slot="hero" near="hero" hidden={!route} />

          <EditorSectionCard
            id="fares"
            title="Fares and cab options"
            text={
              route
                ? `Filled in automatically from Cab fares: the distance, time, “from” price and each cab's fare for ${route}, then “Other services” at the bottom of the page. Change them in Cab fares → Routes.`
                : "Filled in automatically: this page isn't a route in Cab fares, so it shows the cab types and fares overview from Cab fares. Change them in Cab fares."
            }
          >
            <p className="text-[0.9rem] text-moss sm:col-span-2">Each cab shows “Book now” or “Send query” on its own, from Cab inventory: with at least one cab free on the customer&apos;s date it can be booked, with 0 it takes queries.</p>
          </EditorSectionCard>
          <AddedGap slots={CAB_PAGE_SLOTS} slot="fares" near="hero" />

          <EditorSectionCard id="article" title="Article" text={`${route ? "The paragraphs at the very top are the intro: they show above the cab cards, cut to a few lines with “Read more”. Everything from the first photo, table or next heading on shows under the fares section. " : ""}Fares come from Cab fares, not from here.`}>
            <CabBlocks path={["blocks"]} tours={tours} />
          </EditorSectionCard>
          <AddedGap slots={CAB_PAGE_SLOTS} slot="article" near="hero" />

          <EditorSectionCard id="links" title="Links" text="The headings with links at the end of the article, like “Our Tour Packages” and “Our Cab Services”.">
            <LinkSectionsEditor path={["linkSections"]} />
          </EditorSectionCard>
          <AddedGap slots={CAB_PAGE_SLOTS} slot="links" near="hero" />

          <EditorSectionCard id="reviews" title="Reviews" text="Its reviews, after the article: add, change, hide or delete them here (they also appear in Admin → Reviews). They also show on the Cabs page of the destinations this cab ticks.">
            <SubjectReviews subject="cab" slug={initial?.slug ?? null} {...reviews} />
          </EditorSectionCard>
          <AddedGap slots={CAB_PAGE_SLOTS} slot="reviews" near="hero" note="before “Other cab services”" />
          <AddedGap slots={CAB_PAGE_SLOTS} slot="others" near="hero" note="after “Other cab services”" />

          <CardSection cardPrice={cardPrice} hasPhoto={Boolean(data.heroImage)} />

          <EditorSectionCard
            id="where"
            title="Where this cab shows"
            text="Tick the destinations this cab page belongs to and its cab locations. Each ticked destination lists it as a card on its Cabs page by itself; the destination only arranges the order. Its trip type is in Page content → Top of the page."
          >
            <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="The destinations whose Cabs page lists this cab. Type the first letters to find one; draft destinations are marked. With none ticked it shows on no destination." />
            {locations.length ? (
              <Choices
                path={["locations"]}
                label="Show under these cab locations"
                options={locations}
                hint="On /cars/ under each ticked location's tile, and in “More cabs in …” at the bottom of the other cab pages of that location. Add or rename locations on Cab pages → the /cars/ page."
              />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Cab locations: none yet. Add them on{" "}
                <a href={`${ADMIN_PATHS.cabPages}`} className="font-medium text-river underline underline-offset-4">Cab pages</a> → the /cars/ page, under “Cab locations”, then tick them here.
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard id="address" title="Page address" text="Where this cab page lives on the website.">
            {isNew ? (
              <Text path={["slug"]} label="Address" wide hint="The end of the page address: /cars/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{cabPath(data.slug)}</span> (fixed)
              </p>
            )}
          </EditorSectionCard>

          <SeoSection />
          <TaxiLinksSection />
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * What this page's cards on destination pages (e.g. Meghalaya's Cabs page) show: its
 * title and hero photo, and a price from the cab price list. Only a page the price list
 * has no price for types its own price here.
 */
function CardSection({ cardPrice, hasPhoto }: { cardPrice: CabCardPrice; hasPhoto: boolean }) {
  return (
    <EditorSectionCard id="card" title="Destination card" text="Destinations show this cab as a small card (for example on Meghalaya's Cabs page). The card takes its title and photo from this page; the price below is the one thing it can't get anywhere else. Which destinations show it, and its types, are in Settings → Where this cab shows. Nothing here changes this page on the website.">
      {!hasPhoto ? <p className="text-[0.85rem] text-alert sm:col-span-2">No hero photo yet: the cards show a plain placeholder photo.</p> : null}
      {cardPrice ? (
        <p className="text-[0.9rem] text-moss sm:col-span-2">
          Price on the cards: <span className="font-semibold text-ink">from {inr(cardPrice.fare)}</span>, read from Cab fares ({cardPrice.what}). Change it in Cab fares.
        </p>
      ) : (
        <NumberField
          path={["cardFare"]}
          label="Starting price on cards"
          prefix="₹"
          optional
          hint="Cab fares has no price for this page (for example a shared cab or an hourly hire), so type the price the cards show, e.g. 500. Empty shows no price."
        />
      )}
    </EditorSectionCard>
  );
}

/** Where each /cars/ section's cards come from, for the title boxes' hints. */
const SECTION_SOURCE: Record<CarsSectionKey, string> = {
  outstation: "Cards: Cab fares → Routes.",
  packages: "Cards: published Taxi packages.",
  transfers: "Cards: Cab fares → Airport transfers.",
  hourly: "Cards: Cab fares → Hourly, each with its city.",
};

const checkIndex = (data: CabIndexPage) => {
  const parsed = cabIndexSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** The /cars/ page: always live, so there is no Publish button. */
export function CabIndexEditor({ initial, canEdit, tours, linkPages }: { initial: AdminCabIndex; canEdit: boolean; tours: readonly Option[]; /** Every page a link can open, picked by search. */ linkPages: readonly LinkablePage[] }) {
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<CabIndexPage>
      bodyKey="content"
      api={`${ADMIN_API}/cab-settings/cars-page/`}
      adminPath={ADMIN_PATHS.cabPages}
      publicPath={() => "/cars/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={checkIndex}
      canEdit={canEdit}
      tabs={INDEX_TABS}
      sections={indexSections}
      names={NAMES}
      livePreview={INDEX_PREVIEW}
    >
      {() => (
        <>
          <EditorSectionCard id="hero" title="Top of the page" text="The dark banner with the title, background photo, and the Cabs search form.">
            <Text path={["title"]} label="Title" wide hint="The big heading on /cars/ (h1)." />
            <PhotoField path={["heroImage"]} label="Hero photo" nullable hint="Behind the title, darkened. Also the photo in link previews. Empty shows a plain dark panel." />
            <p className="text-[0.9rem] text-moss sm:col-span-2">
              Address: <span className="font-mono text-ink">/cars/</span> (fixed). The Cabs search form here always opens on Outstation, nothing filled in.
            </p>
          </EditorSectionCard>
          <AddedGap slots={CARS_PAGE_SLOTS} slot="hero" near="hero" />

          <EditorSectionCard
            id="locations"
            title="Cab locations"
            text="Tiles under the search form, like on the taxi packages page: one per location, and a tap shows its cab pages with their Trip type chips. Cab pages tick their locations on their own Settings tab; a location no published cab page ticks shows no tile, and with none the section isn't on the page."
          >
            <Text path={["locationsTitle"]} label="Section title" optional wide maxLength={120} placeholder={CARS_LOCATIONS_TITLE} hint="Leave empty to show the title shown greyed." />
            <List<CabLocation>
              path={["cabLocations"]}
              label="Locations, in tile order"
              hint="Removing a location takes it off every cab page that ticks it (when that page is next saved; the website stops showing it at once)."
              make={() => ({ id: "", name: "", image: null })}
              addLabel="Add location"
              max={40}
              title={(l) => l.name || "New location"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "name"]} label="Name" wide maxLength={60} hint="On the tile and in “More cabs in …”, e.g. “Shillong”." />
                  <PhotoField path={[...p, "image"]} label="Tile photo" nullable hint="Empty shows the photo of its first cab page." />
                </>
              )}
            </List>
          </EditorSectionCard>
          <AddedGap slots={CARS_PAGE_SLOTS} slot="locations" near="hero" />

          <EditorSectionCard
            id="fares"
            title="Booking sections"
            text="The four sections under the search form. Their cards fill themselves: routes, airport transfers and hourly slabs from Cab fares, packages from Taxi packages. Only the titles are set here; a section with nothing to show isn't on the page."
          >
            {(Object.keys(CARS_SECTION_TITLES) as CarsSectionKey[]).map((key) => (
              <Text
                key={key}
                path={["sectionTitles", key]}
                label={`“${CARS_SECTION_TITLES[key]}” title`}
                optional
                wide
                maxLength={120}
                placeholder={CARS_SECTION_TITLES[key]}
                hint={`${SECTION_SOURCE[key]} Leave empty to show the title shown greyed.`}
              />
            ))}
          </EditorSectionCard>
          <AddedGap slots={CARS_PAGE_SLOTS} slot="fares" near="hero" />

          <EditorSectionCard id="article" title="Article" text="Everything under the fares overview, top to bottom. Fares come from Cab fares, not from here.">
            <CabBlocks path={["blocks"]} tours={tours} />
          </EditorSectionCard>
          <AddedGap slots={CARS_PAGE_SLOTS} slot="article" near="hero" />

          <EditorSectionCard id="links" title="Links" text="The headings with links at the end of the article, like “Our Tour Packages” and “Our Cab Services”.">
            <LinkSectionsEditor path={["linkSections"]} />
          </EditorSectionCard>
          <AddedGap slots={CARS_PAGE_SLOTS} slot="links" near="hero" />

          <SeoSection />
          <TaxiLinksSection />
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

/**
 * The page's trip types (client request, 26 Dec 2026: one place for both): the filter chips its card
 * shows under, and, by the first one ticked, the tab the Cabs search form opens on, with the places
 * it fills in. A page that belongs to a route in Cab fares always opens on that route.
 */
function TripTypeFields({ route, types, places }: { route: string | null; types: Theme[]; places: BoxPlaces }) {
  const { data, set } = useEditor();
  const page = data as CabPageForm;
  const first = page.cabTypes[0];
  const seen = useRef(first);
  // A new first type moves the form to its tab; the places picked stay when the tab is the same.
  useEffect(() => {
    if (seen.current === first) return;
    seen.current = first;
    const next = boxOfTypes(first ? [first] : [], page.slug);
    if (page.bookingBox?.tab !== next.tab) set(["bookingBox"], next);
  }, [first, page.slug, page.bookingBox?.tab, set]);

  const tab = page.bookingBox?.tab ?? tabOfTypes(page.cabTypes);
  const name = types.find((t) => t.id === first)?.name;
  return (
    <>
      <ThemePicker
        path={["cabTypes"]}
        kind="cabs"
        label="Trip type"
        themes={types}
        hint="What kind of trip this page is about. Visitors can filter the cab cards by it, and the first one you tick decides which tab the search form on this page opens on."
      />
      <div role="status" className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">
        {route ? (
          <>
            The search form opens on the route <span className="font-medium text-ink">{route}</span>, because this page belongs to that route in Cab fares. The trip type is only its filter button here. Change the route in Cab fares → Routes.
          </>
        ) : (
          <>
            The search form opens on <span className="font-medium text-ink">{TAB_NAMES[tab]}</span>
            {name && !hasOwnTab(first) && tab === "outstation" ? <> ({name} has no tab of its own)</> : name && page.cabTypes.length > 1 ? <>, from the first type ticked ({name})</> : null}.
          </>
        )}
      </div>
      {route ? null : (
        <>
          {tab === "airport" ? (
            <Select
              path={["bookingBox", "dir"]}
              label="Direction"
              options={[
                { value: "from", label: "Pickup from the airport" },
                { value: "to", label: "Drop to the airport" },
              ]}
            />
          ) : null}
          <BoxPlaceFields places={places} />
        </>
      )}
    </>
  );
}
