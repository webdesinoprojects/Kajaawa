"use client";

/**
 * The page edit form (the old-site pages in the database, MOVE_PLAN.md, and the company
 * and legal pages), in two tabs like the other forms: "Page content" in the order of the
 * live page (the top: title, "Last updated", hero photo; then the content) and
 * "Settings" (address, kind of page, search engine fields). The shared frame
 * (action bar, save / publish, section menu, error list, leave warning) is ContentEditor;
 * this file lays out the fields, the "Change address" box and the warning shown before
 * a page that others link to is unpublished.
 */
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { FIXED_PAGE_CATEGORIES, GUIDE_CATEGORIES } from "@/content/pages/categories";
import type { Page } from "@/content/pages/schema";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { OnePhoto, PhotoAlt, FieldShell, fieldId, getAt, List, LongText, Select, SharePhotoField, Text, Toggle, useEditor } from "@/features/admin-shell/components/form-kit";
import { BADGE_ICON_LABELS, BADGE_ICONS, MAX_BADGES, type Badge } from "@/content/pages/taxi-badges";
import { errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import { pageGoodToAdd } from "../../page-missing";
import { CATEGORY_LABELS, checkPage, checkPageDraft, PAGE_LIST_KINDS } from "../../pages-admin.schema";
import type { AdminPage } from "../../pages-admin.types";
import type { ApiBody } from "@/server/utils/api-response";
import type { LivePreviewConfig } from "@/features/live-preview/components/live-preview-panel";
import { BodyEditor } from "@/features/blog/components/editor/body-editor";
import type { BoxPlaces } from "@/features/cab-booking/cab-inventory.types";
import { BoxPlaceFields } from "@/features/cab-booking/components/admin/box-places";
import { LinkSectionsEditor } from "@/features/links/components/link-sections-editor";
import { LinkPagesProvider } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { AddedGap, ADDED_NAMES, ADDED_TARGETS, withAdded } from "@/features/sections/components/added-sections-editor";
import { pageSlots } from "../../page-slots";
import { PageBlocks } from "./page-blocks";
import { unpublishWarning } from "./unpublish-warning";

type Option = { value: string; label: string };

const API = `${ADMIN_API}/pages/`;

/** The kinds a new page can be: those whose pages are in the database, except the fixed ones. */
const KINDS = PAGE_LIST_KINDS.map((value) => ({ value, label: CATEGORY_LABELS[value] }));

const TABS: readonly EditorTab[] = [
  { id: "page", label: "Page content", text: "Sections in the top-to-bottom order of the live page.", href: (path) => path },
  { id: "settings", label: "Settings", text: "The page address and what search engines show." },
];

const SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "lastUpdated", "hero", "bookingBox", "cabCards", "badges"] },
  { tab: "page", id: "content", title: "Content", roots: ["blocks", "body"] },
  { tab: "page", id: "links", title: "Links", roots: ["linkSections"] },
  { tab: "settings", id: "basics", title: "Page address", roots: ["path", "category", "layout"] },
  { tab: "settings", id: "home", title: "On the home page", roots: ["home"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
  { tab: "settings", id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks"] },
];

/** With the sections added on this page, each after the box its gap follows. */
const sectionsWithAdded = (data: Page) => withAdded(SECTIONS, data.added, pageSlots(data.category === "taxi"), { cards: "hero" });

/** Company and legal pages are one written document: their links are in its text. */
const COMPANY_SECTIONS = SECTIONS.filter((s) => s.id !== "links");

const NAMES: Record<string, string> = {
  ...ADDED_NAMES,
  path: "Address", hero: "Hero photo", description: "Description", robots: "Robots", blocks: "Block", content: "Text", src: "Photo address", alt: "Description",
  linkSections: "Link section", links: "Link", label: "Name", href: "Page",
  items: "Item", head: "Header row", rows: "Row", caption: "Caption", slugs: "Tour", level: "Size", place: "Place",
  layout: "Cards", body: "Content", bookingBox: "Cabs search form", tab: "Opens on", trip: "Trip", dir: "Direction", from: "Pickup filled in", to: "Drop filled in", city: "City filled in", loc: "Location", price: "Price", lines: "Extras", cta: "Button text", category: "Kind of page", cabCards: "Cab cards", show: "Show", badges: "Label", icon: "Icon",
};

/** Which part of the page each section edits, for the live preview beside the form. */
const LIVE_PREVIEW: LivePreviewConfig<Page> = {
  kind: "page",
  targets: { hero: "top", content: "article", links: "#page-links", "taxi-links": "end", ...ADDED_TARGETS },
  // What a new page can't have yet: its address, and the photo a guide needs.
  prepare: (page) => ({
    ...page,
    path: page.path || "/new-page/",
    hero: page.hero ?? (GUIDE_CATEGORIES.includes(page.category) ? { src: "/wp-content/uploads/2022/01/Dawki-River-5.jpg", alt: "" } : null),
  }),
};

/** A new page; its kind is chosen on the Add page form. */
const blankPage = (): Page => ({
  path: "",
  layout: "standard",
  category: PAGE_LIST_KINDS[0] ?? "package_list",
  seo: { title: "", description: "" },
  title: "",
  hero: null,
  blocks: [],
  added: [],
  linkSections: [],
});

/** The layout follows the kind (the server does the same): only taxi pages use the taxi layout. */
const withLayout = (data: Page) => ({ ...data, layout: data.category === "taxi" ? "taxi" : "standard" });
const checkPageData = (data: Page) => {
  const checked = checkPage(withLayout(data));
  return checked.ok ? null : checked.fields;
};
/** A draft needs only its title and address. */
const checkDraft = (data: Page) => {
  const checked = checkPageDraft(withLayout(data));
  return checked.ok ? null : checked.fields;
};

export function PageEditor({
  initial,
  canEdit,
  tours,
  boxLocations = [],
  boxPlaces = null,
  linkPages,
}: {
  initial: AdminPage | null;
  canEdit: boolean;
  tours: readonly Option[];
  /** Taxi pages: the sightseeing locations in Cab fares. */
  boxLocations?: readonly Option[];
  /** Taxi pages: the places their Cabs search form can open with (Cab inventory). */
  boxPlaces?: BoxPlaces | null;
  /** Every page a link can open, picked by search. */
  linkPages: readonly LinkablePage[];
}) {
  // Fixed (locked) pages stay published and keep their address: no publish buttons, no address change.
  // Company and legal pages also have their own screen and no kind; the 4 taxi pages stay in Pages.
  const fixed = Boolean(initial?.locked);
  const company = Boolean(initial && FIXED_PAGE_CATEGORIES.includes(initial.page.category));
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<Page>
      bodyKey="page"
      api={API}
      adminPath={company ? ADMIN_PATHS.companyPages : ADMIN_PATHS.pages}
      fixed={fixed}
      publicPath={(path) => path}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.page }}
      blank={blankPage}
      check={checkPageData}
      checkDraft={checkDraft}
      goodToAdd={pageGoodToAdd}
      canEdit={canEdit}
      tabs={TABS}
      sections={company ? COMPANY_SECTIONS : sectionsWithAdded}
      names={NAMES}
      livePreview={LIVE_PREVIEW}
      beforeUnpublish={initial && !fixed ? () => unpublishWarning(`${API}${initial.id}/links/`) : undefined}
    >
      {({ data, isNew, dirty, version }) => {
        const taxi = data.category === "taxi";
        const gap = (slot: string, note?: string) => (company ? null : <AddedGap slots={pageSlots(taxi)} slot={slot} near="hero" note={note} />);
        return (
        <>
          <EditorSectionCard
            id="hero"
            title="Top of the page"
            text={
              data.category === "taxi"
                ? "The dark panel with the breadcrumb, the title, the photo behind them and the Cabs search form."
                : "The dark panel with the breadcrumb, the title and (on legal pages) the “Last updated” date."
            }
          >
            <Text path={["title"]} label="Title" wide hint="The big heading on the page (h1) and the breadcrumb." />
            {data.category === "legal" ? <LastUpdatedField /> : null}
            {GUIDE_CATEGORIES.includes(data.category) ? (
              <p className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">
                A guide needs a photo. Its card on the home page is set on the Settings tab, under “On the home page”.
              </p>
            ) : null}
            <HeroFields />
            {data.category === "taxi" ? <TaxiBoxFields locations={boxLocations} places={boxPlaces} /> : null}
            {data.category === "taxi" ? (
              <List
                path={["badges"]}
                label="Labels"
                hint={`Short selling points shown with an icon in a strip under the dark panel, above the page's first heading, e.g. “No Hidden Charges”. At most ${MAX_BADGES}. None: no strip.`}
                make={(): Badge => ({ text: "", icon: "check" })}
                max={MAX_BADGES}
                addLabel="Add label"
                title={(b: Badge) => b.text || "New label"}
              >
                {(p) => (
                  <>
                    <Text path={[...p, "text"]} label="Label" maxLength={60} />
                    <Select path={[...p, "icon"]} label="Icon" options={BADGE_ICONS.map((value) => ({ value, label: BADGE_ICON_LABELS[value] }))} />
                  </>
                )}
              </List>
            ) : null}
          </EditorSectionCard>

          {gap("hero", taxi ? "above the cab cards" : undefined)}
          {taxi ? gap("cards", "below the cab cards") : null}

          <EditorSectionCard id="content" title="Content" text={`Everything under the title, top to bottom.${data.category === "taxi" ? " The paragraphs at the very top are the intro: they show above the cab cards, cut to a few lines with “Read more”." : ""}`}>
            {data.path === "/contact-us/" ? (
              <p className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">
                The name, phone number, email and address are shown under this text automatically, from the site&apos;s business details (they must match the Google listing), so they aren&apos;t edited here.
              </p>
            ) : null}
            {/* Company and legal pages are written like a document; the others block by block. */}
            {data.body ? <BodyEditor path={["body"]} tours={tours} label="Page text" /> : <PageBlocks path={["blocks"]} tours={tours} addSections={!company} />}
          </EditorSectionCard>
          {gap("content")}

          {company ? null : (
            <EditorSectionCard id="links" title="Links" text="The headings with links at the end of the page, like “Our Tour Packages” and “Our Cab Services”.">
              <LinkSectionsEditor path={["linkSections"]} />
            </EditorSectionCard>
          )}
          {gap("links")}

          <EditorSectionCard id="basics" title="Page address" text="Not shown on the page.">
            {isNew ? (
              <Text path={["path"]} label="Address" wide placeholder="/meghalaya-winter-packages/" hint="The whole address, with / at both ends. Small letters, numbers and dashes. Can be changed later (the old one then redirects)." />
            ) : fixed ? (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{data.path}</span> (fixed: {company ? "the footer links" : "the header and footer link"} to it)
              </p>
            ) : (
              <AddressBox id={initial!.id} path={data.path} version={version} dirty={dirty} canEdit={canEdit} />
            )}
            {company ? null : isNew ? (
              <Select path={["category"]} label="Kind of page" wide options={KINDS} hint="Where it is listed in the admin and, for guides, on the home page later. Guides need a hero photo. Fixed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Kind of page: <span className="font-medium text-ink">{CATEGORY_LABELS[data.category]}</span>
              </p>
            )}
          </EditorSectionCard>

          {company ? null : (
            <EditorSectionCard
              id="home"
              title="On the home page"
              text="The home page's photo-card rows are now filled in Admin → Home page, by searching for the page each card opens (19 Dec 2026)."
            >
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                To put this page on the home page, open{" "}
                <a href={ADMIN_PATHS.homePage} className="font-medium text-river underline underline-offset-4">
                  Admin → Home page
                </a>
                , add a card to a row and search for this page.
              </p>
            </EditorSectionCard>
          )}

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the hero photo" />
          </EditorSectionCard>

          <EditorSectionCard id="taxi-links" title="Our Taxi Service" text="The row of taxi links just above the footer. Its title and links are the same on every page: Admin → Site settings → Our Taxi Service.">
            <Toggle path={["taxiLinks"]} label="Show “Our Taxi Service” at the bottom of this page" fallback />
          </EditorSectionCard>
        </>
        );
      }}
    </ContentEditor>
    </LinkPagesProvider>
  );
}


/** Legal pages: the date shown under the title. Set by hand; empty shows no date. */
function LastUpdatedField() {
  const { data, set, errors, disabled } = useEditor();
  const value = (getAt(data, ["lastUpdated"]) as string | undefined) ?? "";
  const id = fieldId(["lastUpdated"]);
  const error = errors.lastUpdated;
  return (
    <FieldShell id={id} label="Last updated" hint="Shown under the title. Change it when the policy itself changes, not for a typo." error={error}>
      <input
        id={id}
        type="date"
        value={value}
        disabled={disabled}
        onChange={(e) => set(["lastUpdated"], e.target.value || undefined)}
        aria-invalid={Boolean(error)}
        className={inputClass(Boolean(error))}
      />
    </FieldShell>
  );
}

/** The hero photo and its description, or none (null: a plain dark panel). */
function HeroFields() {
  const { data, set } = useEditor();
  const hero = getAt(data, ["hero"]) as { src: string; alt: string } | null | undefined;
  return (
    <OnePhoto
      path={["hero", "src"]}
      label="Hero photo"
      hint="Behind the title, darkened. Also the photo in link previews. Without one, a plain dark panel."
      onChange={(src) => set(["hero"], src ? { src, alt: "" } : null)}
    >
      {hero?.src ? <PhotoAlt path={["hero", "alt"]} /> : null}
    </OnePhoto>
  );
}

/**
 * The saved address, and a box to move the page to a new one. Moving is its own action
 * (not part of Save): it adds a 301 redirect from the old address at once.
 */
function AddressBox({ id, path, version, dirty, canEdit }: { id: string; path: string; version: string; dirty: boolean; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function move() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}${id}/address/`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: value.trim(), version }),
        signal: AbortSignal.timeout(30_000),
      });
      const reply = (await res.json()) as ApiBody<AdminPage>;
      if (!reply.ok) {
        setError(reply.error.fields?.path ?? reply.error.message);
        setBusy(false);
        return;
      }
      // The editor starts again from the moved page (new address and version).
      window.location.reload();
    } catch {
      setError("Couldn't reach the server. The address didn't change. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <p className="text-[0.9rem] text-moss">
        Address: <span className="font-mono text-ink">{path}</span>
        {!canEdit ? null : !open ? (
          <button
            type="button"
            disabled={dirty}
            title={dirty ? "Save your changes first" : undefined}
            onClick={() => setOpen(true)}
            className="ml-3 font-medium text-river underline decoration-river/30 underline-offset-2 hover:decoration-river disabled:text-moss disabled:no-underline"
          >
            Change address
          </button>
        ) : null}
      </p>
      {open ? (
        <div className="flex flex-col gap-2 rounded-xl border border-ink/12 bg-fog/40 p-4">
          <label htmlFor="new-address" className={labelClass}>
            New address
          </label>
          <input id="new-address" value={value} onChange={(e) => setValue(e.target.value)} className={`${inputClass(Boolean(error))} font-mono`} />
          <p className="text-[0.82rem] text-moss">The old address will send visitors and Google here (a permanent redirect, added to Redirects). Links on other pages keep working through it.</p>
          {error ? <p className={errorBox}>{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={move} disabled={busy || value.trim() === path} className={`${primaryButton} h-10 px-4`}>
              {busy ? <span aria-hidden="true" className={spinner} /> : null}
              Move page
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setValue(path);
                setError(null);
              }}
              className={`${secondaryButton} h-10 px-4`}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const BOX_TABS = [
  ["outstation", "Outstation"],
  ["sightseeing", "Sightseeing"],
  ["airport", "Airport"],
  ["hourly", "Hourly"],
] as const;

type TaxiBox = NonNullable<Page["bookingBox"]>;

/**
 * Taxi pages: what the Cabs search form at the top opens on and fills in, saved with the
 * page. Places are picked from Cab inventory (26 Dec 2026), like the fares', so the names match.
 */
function TaxiBoxFields({ locations, places }: { locations: readonly Option[]; places: BoxPlaces | null }) {
  const { data, set, disabled } = useEditor();
  const box = (data as Page).bookingBox;
  const id = fieldId(["bookingBox", "tab"]);
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className={labelClass}>
          Cabs search form opens on
        </label>
        <select
          id={id}
          value={box?.tab ?? "outstation"}
          disabled={disabled}
          onChange={(e) => {
            const tab = e.target.value as TaxiBox["tab"];
            set(["bookingBox"], { tab, ...(tab === "airport" ? { dir: "from" } : tab === "outstation" ? { trip: "oneway" } : {}) });
          }}
          className={`${inputClass(false)} appearance-auto`}
        >
          {BOX_TABS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="text-[0.85rem] text-moss">What is chosen and filled in when a visitor arrives.</span>
      </div>
      {box?.tab === "outstation" ? (
        <Select
          path={["bookingBox", "trip"]}
          label="Trip"
          options={[
            { value: "oneway", label: "One way" },
            { value: "round", label: "Round trip" },
          ]}
        />
      ) : null}
      {box?.tab === "airport" ? (
        <Select
          path={["bookingBox", "dir"]}
          label="Direction"
          options={[
            { value: "from", label: "Pickup from the airport" },
            { value: "to", label: "Drop to the airport" },
          ]}
        />
      ) : null}
      {places ? <BoxPlaceFields places={places} /> : null}
      {box?.tab === "sightseeing" ? <Select path={["bookingBox", "loc"]} label="Location" optional options={locations} /> : null}
      <CabCardsFields box={box} locations={locations} />
    </>
  );
}

/** The cab cards' automatic title, as the page works it out from the search form. */
function cabCardsTitle(box: TaxiBox | undefined, locations: readonly Option[]): string {
  if (box?.tab === "hourly") return `${box.city || "Shillong"} taxi fare & cab options`;
  if (box?.tab === "sightseeing") return `${locations.find((l) => l.value === box.loc)?.label ?? "Shillong"} sightseeing taxi fare & cab options`;
  if (box?.from && box.to) return `${box.from} to ${box.to} taxi fare & cab options`;
  return "Taxi fare & cab options";
}

/**
 * Taxi pages: the cab cards from Admin → Cab fares (client request, 20 Dec 2026), for what the
 * search form above opens on. They take the place of the old vehicle cards on the page.
 */
function CabCardsFields({ box, locations }: { box: TaxiBox | undefined; locations: readonly Option[] }) {
  const { data, set, disabled } = useEditor();
  const cards = (data as Page).cabCards;
  const shown = cards?.show !== false;
  const id = fieldId(["cabCards", "show"]);
  return (
    <>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-cloud/60 p-4 sm:col-span-2">
        <input id={id} type="checkbox" checked={shown} disabled={disabled} onChange={(e) => set(["cabCards"], { ...cards, show: e.target.checked })} className="mt-1 size-4 accent-river" />
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">Show the cab cards</span>
          <span className="text-[0.85rem] text-moss">
            One card per cab with its price from Admin → Cab fares, like a cab page&apos;s, for what the search form opens on (hourly: the shortest hourly package; airport: that transfer; sightseeing: each cab&apos;s cheapest package there). They open the page, right under the search form, in place of the page&apos;s old vehicle cards. Hidden when Cab fares has no prices for it (airport and hourly pages then show no cards at all).
          </span>
        </span>
      </label>
      {shown ? <Text path={["cabCards", "title"]} label="Cab cards title" optional wide maxLength={200} placeholder={cabCardsTitle(box, locations)} hint="The heading above the cab cards. Leave empty to use the old vehicle cards' heading (e.g. “Choose Your Shillong Taxi”), or the title shown greyed when there is none." /> : null}
    </>
  );
}
