"use client";

/**
 * The attraction edit form (Admin → Attractions, 16 Dec 2026): "Page content" in the order
 * of the attraction's own page, and "Settings" for its address, destination, filters,
 * labels and what search engines show. The fields are the ones the destination's
 * Attractions tab used to edit for each attraction.
 *
 * The shared frame (action bar, save / publish, tabs, section menu, error list, leave
 * warning) is ContentEditor. People with view access only see it read-only.
 */
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { LISTING_PAGE_LABELS, LISTING_PAGES } from "@/content/destinations/listing-pages";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { attractionSeoDescription, attractionSeoTitle, attractionVisitTitle, type Attraction } from "@/content/attractions/schema";
import { hasAddressCode } from "@/content/address-codes";
import { attractionPath } from "@/content/destinations/slugs";
import type { Label } from "@/content/labels/schema";
import type { Theme } from "@/content/themes/schema";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { makeGaps } from "@/features/sections/components/added-sections-editor";
import { ATTRACTION_SLOTS } from "../attraction-slots";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { CodedAddress, Choices, ImageFields, Lines, LongText, Optional, SearchChoices, Text } from "@/features/admin-shell/components/form-kit";
import { PhotoList } from "@/features/admin-shell/components/photo-list";
import { ThemePicker } from "@/features/settings/components/theme-picker";
import { MainDestinationSelect } from "@/features/destinations/components/editor/main-destination-select";
import { ArrangeList, type ArrangeItem } from "@/features/destinations/components/editor/arrange-list";
import { attractionGoodToAdd } from "../attraction-missing";
import { checkAttraction, checkAttractionDraft } from "../attractions-admin.schema";
import type { AdminAttraction } from "../attractions-admin.types";

const TABS: readonly EditorTab[] = [
  { id: "page", label: "Page content", text: "In the order of the attraction's own page, top to bottom. The card on the destination's pages uses the name, place, short text and cover photo." },
  { id: "settings", label: "Settings", text: "The page address and destinations, its filters and labels, and what search engines show." },
];

const SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "top", title: "Name & card", roots: ["name", "place", "text"] },
  { tab: "page", id: "photos", title: "Photos", roots: ["image", "images"] },
  { tab: "page", id: "details", title: "About & visiting details", roots: ["details"] },
  { tab: "page", id: "visits", title: "Tours that visit it", roots: ["visitTitle", "visitOrder"] },
  { tab: "settings", id: "address", title: "Address & destinations", roots: ["slug", "destinations", "destination"] },
  { tab: "settings", id: "where", title: "Where it shows", roots: ["pages", "themes", "labels"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

const NAMES: Record<string, string> = {
  name: "Name", place: "Place", text: "Short text", image: "Cover photo", images: "Photo", src: "Photo address", alt: "Description",
  details: "Visiting details", about: "About", timings: "Timings", entry: "Entry fee", bestTime: "Best time", duration: "Time to spend",
  fromShillong: "From Shillong", tips: "Tips", visitTitle: "Section title", visitOrder: "Tours that visit it", slug: "Address", destination: "Main destination", destinations: "Destination", themes: "Themes",
  labels: "Labels", pages: "Show on", seo: "Search engines", title: "Page title", description: "Description",
};

/** Where staff can add their own sections (30 Dec 2026). The last two follow parts of the page that fill themselves. */
const GAPS = makeGaps([{ path: ["added"], slots: ATTRACTION_SLOTS, follows: { others: "visits", end: "visits" }, notes: { visits: "after the tours", others: "after the other places", end: "at the bottom of the page" } }]);

/** Which part of the page each section edits, for the live preview beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<Attraction> = {
  kind: "attraction",
  targets: { top: "top", photos: 'section[aria-label="Photos"]', details: '[aria-labelledby="about-title"]', visits: "#visit-title" },
  // A new attraction gets its address when it is added.
  prepare: (a) => (a.slug ? a : { ...a, slug: "new-attraction" }),
};

const blankAttraction = (): Attraction => ({
  slug: "",
  pages: ["attractions"],
  destination: "",
  destinations: [],
  visitOrder: [],
  name: "",
  place: "",
  text: "",
  image: { src: "", alt: "" },
  images: [],
  stops: [],
  themes: [],
  labels: [],
  added: [],
  seo: {},
});

/** At most `n` characters, cut at a word with "…". */
const shorten = (text: string, n: number) => (text.length <= n ? text : `${text.slice(0, n).replace(/\s+\S*$/, "")}…`);

/** A draft needs only its name and address. */
const checkDraft = (data: Attraction) => {
  const checked = checkAttractionDraft(data);
  return checked.ok ? null : checked.fields;
};

const check = (data: Attraction) => {
  const checked = checkAttraction(data);
  return checked.ok ? null : checked.fields;
};

export function AttractionEditor({
  initial,
  canEdit,
  destinations,
  labels,
  themes,
  visitors,
  linkPages,
}: {
  /** null = adding a new attraction. */
  initial: AdminAttraction | null;
  canEdit: boolean;
  /** Every destination (drafts marked), to pick the one it belongs to. */
  destinations: { value: string; label: string }[];
  /** Every label (Admin → Labels). */
  labels: Label[];
  /** The attraction theme list (Admin → Themes). */
  themes: Theme[];
  /** The tours and experiences whose itinerary days pick it (drafts too), to arrange. */
  visitors: ArrangeItem[];
  /** Every page an added section can show as a card or open. */
  linkPages: LinkablePage[];
}) {
  const labelOptions = labels.map((l) => ({ value: l.id, label: l.name }));
  // As saved: only an earlier attraction's address contains its main destination, which is then fixed.
  const destination = initial?.attraction.destination ?? "";
  const fixedMain = Boolean(initial && !hasAddressCode(initial.slug, "attraction"));
  const destinationName = (slug: string) => destinations.find((d) => d.value === slug)?.label ?? slug;

  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<Attraction>
      bodyKey="attraction"
      api={`${ADMIN_API}/attractions/`}
      adminPath={ADMIN_PATHS.attractions}
      publicPath={(slug) => attractionPath(destination, slug)}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.attraction }}
      blank={blankAttraction}
      check={check}
      checkDraft={checkDraft}
      goodToAdd={attractionGoodToAdd}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
      gaps={GAPS}
      livePreview={LIVE_PREVIEW}
    >
      {({ data, isNew }) => (
        <>
          {/* ------------------------------------------------ Page content */}

          <EditorSectionCard id="top" title="Name & card" text="The big name at the top of its page, and its card in “Top attractions” and on the destination's Places to Visit page.">
            <Text path={["name"]} label="Name" wide hint="e.g. “Double Decker Root Bridge”." />
            <Text path={["place"]} label="Place" hint="Shown under the name with a location pin, exactly as typed, e.g. “Nongriat” or “Shillong, Meghalaya”." />
            <LongText path={["text"]} label="Short text" rows={3} hint="One or two lines on its card." />
          </EditorSectionCard>

          <EditorSectionCard id="photos" title="Photos" text="The cover photo is on its card and first at the top of its page; the others follow in the page's gallery.">
            <ImageFields path={["image"]} label="Cover photo" />
            <PhotoList path={["images"]} label="More photos" />
          </EditorSectionCard>

          <EditorSectionCard id="details" title="About & visiting details" text="The text and the facts box on its page. Without them, the page shows only the short text.">
            <Optional path={["details"]} label="Has page details (about, timings, entry…)" make={() => ({ about: [] as string[], tips: [] as string[] })}>
              <Lines path={["details", "about"]} label="About" paragraphs rows={5} hint="The first paragraph is also Google's description, unless one is typed in Settings." />
              <Text path={["details", "timings"]} label="Timings" optional />
              <Text path={["details", "entry"]} label="Entry fee" optional />
              <Text path={["details", "bestTime"]} label="Best time" optional />
              <Text path={["details", "duration"]} label="Time to spend" optional />
              <Text path={["details", "fromShillong"]} label="From Shillong" optional />
              <Lines path={["details", "tips"]} label="Tips" rows={3} />
            </Optional>
          </EditorSectionCard>

          <EditorSectionCard
            id="visits"
            title="Tours that visit it"
            text="Its page lists every published tour and experience that picks it in an itinerary day (Itinerary → “Attractions on this day”, in each one's own editor). Here you can change the section title and arrange the order; to add or remove one, change that tour's or experience's itinerary."
          >
            <Text
              path={["visitTitle"]}
              label="Section title"
              optional
              wide
              maxLength={120}
              placeholder={attractionVisitTitle({ name: data.name || "…" })}
              hint="Leave empty to show the title shown greyed."
            />
            <ArrangeList
              path={["visitOrder"]}
              label="Tours and experiences"
              items={visitors}
              fresh="last"
              empty={isNew ? "Save the attraction first; then pick it in a tour's or experience's itinerary." : "No tour or experience picks it yet. Pick it in a tour's or experience's itinerary (“Attractions on this day”)."}
            />
          </EditorSectionCard>

          {/* ------------------------------------------------ Settings */}

          <EditorSectionCard id="address" title="Address & destinations" text="Tick every destination that should list it. They can be changed at any time; its page address stays the same.">
            <SearchChoices path={["destinations"]} label="Destinations" options={destinations} placeholder="Search destinations, e.g. “me” for Meghalaya" hint="E.g. Shillong, Meghalaya and India for Elephant Falls. It shows on each one's pages; draft destinations are marked." />
            {fixedMain ? (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Main destination: <span className="text-ink">{destinationName(destination)}</span>. Its page address contains it, so it stays ticked and can&apos;t change.
              </p>
            ) : (
              <MainDestinationSelect
                path={["destination"]}
                destinations={destinations}
                ticked={data.destinations}
                current={data.destination}
                hint="Shown in its page's breadcrumb, e.g. Home › Destinations › Shillong › Places to Visit; its other places show on the page too. Pick the closest place, e.g. Shillong rather than Meghalaya."
              />
            )}
            {isNew ? (
              <>
                <CodedAddress path={["slug"]} titlePath={["name"]} folder="/attractions/" kind="attraction" />
              </>
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{attractionPath(destination, data.slug)}</span> (fixed)
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard id="where" title="Where it shows" text="Which pages of its destinations show it, its filter chips and its labels. The order is arranged on each destination's Attractions page tab.">
            <Choices
              path={["pages"]}
              label="Show on its destinations'"
              options={LISTING_PAGES.map((p) => ({ value: p, label: LISTING_PAGE_LABELS[p] }))}
              locked={["attractions"]}
              hint="Always on the Attractions page. Tick the Tours page or the Things to do page to put it in that page's “Top attractions” row too, when it has that row's label."
            />
            <ThemePicker path={["themes"]} kind="attractions" label="Attraction themes" themes={themes} hint="The filter chips on the destination's Places to Visit page. From the attraction themes on Admin → Themes, shared by every destination." />
            <Choices path={["labels"]} label="Labels" options={labelOptions} hint="The “Top attractions” rows show the attractions with the label each one chose. A label with its badge on shows on the card." />
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google shows for its page. Leave a box empty to keep it automatic (shown greyed).">
            <Text path={["seo", "title"]} label="Page title" optional wide maxLength={120} placeholder={attractionSeoTitle({ name: data.name || "…", place: data.place })} hint="About 60 characters show in Google." />
            <LongText
              path={["seo", "description"]}
              label="Description"
              optional
              rows={3}
              maxLength={300}
              hint={`About 160 characters show in Google. Empty: the first About paragraph, else the short text${attractionSeoDescription(data) ? ` (now: “${shorten(attractionSeoDescription(data), 120)}”)` : ""}.`}
            />
            <Optional path={["seo", "image"]} label="Use its own share photo" make={() => ({ src: "", alt: "" })}>
              <ImageFields path={["seo", "image"]} label="Share photo" />
            </Optional>
            <p className="text-[0.85rem] text-moss sm:col-span-2">The picture shown with a link to its page (Google, WhatsApp, Facebook). Without its own, the cover photo.</p>
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}
