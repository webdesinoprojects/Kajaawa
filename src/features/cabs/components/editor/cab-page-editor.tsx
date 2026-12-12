"use client";

/**
 * The cab page edit forms: a /cars/<slug>/ page (CabPageEditor) and the /cars/ page
 * itself (CabIndexEditor). Organized into two tabs ("Page content" in the top-to-bottom
 * order of the live page, and "Settings" for the page address and search-engine metadata).
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { CAB_TYPES, cabTypeLabel } from "@/content/cabs/types";
import { cabIndexSchema, cabPageSchema, type CabIndexPage } from "@/content/cabs/schema";
import { cabPath } from "@/content/cabs/slugs";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { LongText, NumberField, PhotoField, Select, Text, useEditor } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass } from "@/features/admin-shell/components/ui";
import { unpublishWarning } from "@/features/pages/components/editor/unpublish-warning";
import { issueFields } from "../../cab-pages-admin.schema";
import { bookingBoxSchema } from "@/features/cab-booking/cab-fares-admin.schema";
import type { AdminCabIndex, AdminCabPage, CabBookingBox, CabPageForm } from "../../cab-pages-admin.types";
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
  { tab: "page", id: "fares", title: "Cab types and fares", roots: [] },
  { tab: "page", id: "article", title: "Article", roots: ["blocks"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

/** A cab page also has its URL slug and what its cards on destination pages show. */
const PAGE_SECTIONS: readonly EditorSection[] = [
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "heroImage", "bookingBox"] },
  { tab: "page", id: "fares", title: "Fares and cab options", roots: [] },
  { tab: "page", id: "article", title: "Article", roots: ["blocks"] },
  { tab: "page", id: "card", title: "Destination card", roots: ["cardFare", "cabType"] },
  { tab: "settings", id: "address", title: "Page address", roots: ["slug"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

/** Where this cab shows: its trip's places (from Cab fares) and the destinations they match. */
export type CabReach = { trip: string[]; destinations: { name: string; slug: string; draft: boolean }[] };

/** The price the cab price list gives this page's cards, if any (fare-engine.ts cardFare). */
export type CabCardPrice = { fare: number; what: string } | null;

const NAMES: Record<string, string> = {
  heroImage: "Hero photo", bookingBox: "Cabs search form", tab: "Opens on", dir: "Direction", from: "Pickup filled in", to: "Drop filled in", city: "City filled in", cardFare: "Starting price on cards", cabType: "Cab type", description: "Description", blocks: "Block", content: "Text", items: "Item", head: "Header row",
  rows: "Row", caption: "Caption", slugs: "Tour", columns: "Column", stops: "Stops", days: "Day", marker: "Marker",
  duration: "Duration", number: "Number", route: "Route", level: "Size",
};

const blankPage = (): CabPageForm => ({ slug: "", seo: { title: "", description: "" }, title: "", heroImage: null, blocks: [], bookingBox: null });

function SeoSection() {
  return (
    <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
      <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
      <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
    </EditorSectionCard>
  );
}

const checkPage = (data: CabPageForm) => {
  const parsed = cabPageSchema.safeParse(data);
  const box = bookingBoxSchema.safeParse(data.bookingBox ?? null);
  const errors = {
    ...(parsed.success ? {} : issueFields(parsed.error)),
    ...(box.success ? {} : Object.fromEntries(Object.entries(issueFields(box.error)).map(([k, v]) => [`bookingBox.${k}`, v]))),
  };
  return Object.keys(errors).length ? errors : null;
};

export function CabPageEditor({
  initial,
  canEdit,
  tours,
  cardPrice,
  autoType,
  reach,
  route,
}: {
  initial: AdminCabPage | null;
  canEdit: boolean;
  tours: readonly Option[];
  /** From the cab price list; null when it has no price for this page (or the page is new). */
  cardPrice: CabCardPrice;
  /** The kind Cab fares gives this page (outstation, airport, hourly); null when it can't tell. */
  autoType: string | null;
  /** Null for a new page (not saved yet, so nothing links to it). */
  reach: CabReach | null;
  /** The Cab fares route this page belongs to ("Shillong → Dawki"); its search form then opens on it. */
  route: string | null;
}) {
  return (
    <ContentEditor<CabPageForm>
      bodyKey="page"
      api={`${ADMIN_API}/cab-pages/`}
      adminPath={ADMIN_PATHS.cabPages}
      publicPath={cabPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.page }}
      blank={blankPage}
      check={checkPage}
      canEdit={canEdit}
      tabs={PAGE_TABS}
      sections={PAGE_SECTIONS}
      names={NAMES}
      beforeUnpublish={initial ? () => unpublishWarning(`${ADMIN_API}/cab-pages/${initial.id}/links/`) : undefined}
    >
      {({ data, isNew }) => (
        <>
          <EditorSectionCard id="hero" title="Top of the page" text="The dark banner with the title, background photo, and the Cabs search form.">
            <Text path={["title"]} label="Title" wide hint="The big heading on the page (h1), in the breadcrumb, and on destination cab cards." />
            <PhotoField path={["heroImage"]} label="Hero photo" nullable hint="Behind the title, darkened. Also the photo in link previews and on destination cab cards. Empty shows a plain dark panel." />
            <BookingBoxFields route={route} />
          </EditorSectionCard>

          <EditorSectionCard
            id="fares"
            title="Fares and cab options"
            text={
              route
                ? `Filled in automatically from Cab fares: the distance, time, “from” price and each cab's fare for ${route}, then “Other services” at the bottom of the page. Change them in Cab fares → Routes.`
                : "Filled in automatically: this page isn't a route in Cab fares, so it shows the cab types and fares overview from Cab fares. Change them in Cab fares."
            }
          />

          <EditorSectionCard id="article" title="Article" text="Everything under the fares section, top to bottom. Fares come from Cab fares, not from here.">
            <CabBlocks path={["blocks"]} tours={tours} />
          </EditorSectionCard>

          <CardSection cardPrice={cardPrice} autoType={autoType} reach={reach} hasPhoto={Boolean(data.heroImage)} />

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
        </>
      )}
    </ContentEditor>
  );
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * What this page's cards on destination pages (e.g. Meghalaya's Cabs page) show: its
 * title and hero photo, and a price from the cab price list. Only a page the price list
 * has no price for types its own price here.
 */
function CardSection({ cardPrice, autoType, reach, hasPhoto }: { cardPrice: CabCardPrice; autoType: string | null; reach: CabReach | null; hasPhoto: boolean }) {
  return (
    <EditorSectionCard id="card" title="Destination card" text="Destinations show this cab as a small card (for example on Meghalaya's Cabs page). The card takes its title and photo from this page; the type and price below are the two things it can't get anywhere else. Nothing here changes this page on the website.">
      <Reach reach={reach} />
      <Select
        path={["cabType"]}
        label="Cab type"
        optional
        options={CAB_TYPES.map((t) => ({ value: t.id, label: t.label }))}
        hint={
          autoType
            ? `Used for the filter chips on destination Cabs pages. “None” uses the type from Cab fares: ${cabTypeLabel(autoType)}.`
            : "Used for the filter chips on destination Cabs pages. Cab fares can't tell this page's type (it isn't linked to a route, airport or city), so choose one; with none, the card shows only under “All”."
        }
      />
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

/**
 * Which destinations show this cab: those whose places include its trip's pickup or drop
 * (or its city). A page with no trip in Cab fares shows on none, so it gets a warning.
 */
function Reach({ reach }: { reach: CabReach | null }) {
  if (!reach) return <p className="text-[0.9rem] text-moss sm:col-span-2">Once saved and linked to a route or city in Cab fares, this cab shows on every destination whose places include it.</p>;
  if (!reach.trip.length) {
    return (
      <p className="text-[0.85rem] text-alert sm:col-span-2">
        Not linked to a route, airport or city in Cab fares, so it won’t show on any destination. Link it: pick this page on a route in Cab fares → Routes, or set its Cabs search form (Top of the page) to an airport or hourly city.
      </p>
    );
  }
  return (
    <p className="text-[0.9rem] text-moss sm:col-span-2">
      Trip (from Cab fares): {reach.trip.join(" → ")}.{" "}
      {reach.destinations.length ? (
        <>
          Shows on:{" "}
          {reach.destinations.map((d, i) => (
            <span key={d.slug}>
              {i ? ", " : ""}
              <span className="font-medium text-ink">{d.name}</span>
              {d.draft ? " (draft)" : ""}
            </span>
          ))}
          .
        </>
      ) : (
        <span className="text-alert">No destination has these places yet, so it shows on none. Add one of them to a destination’s places (Destination → Settings).</span>
      )}
    </p>
  );
}

const checkIndex = (data: CabIndexPage) => {
  const parsed = cabIndexSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** The /cars/ page: always live, so there is no Publish button. */
export function CabIndexEditor({ initial, canEdit, tours }: { initial: AdminCabIndex; canEdit: boolean; tours: readonly Option[] }) {
  return (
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
      sections={INDEX_SECTIONS}
      names={NAMES}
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

          <EditorSectionCard id="fares" title="Cab types and fares" text="Filled in automatically: the cab types and fares overview from Cab fares. Change them in Cab fares." />

          <EditorSectionCard id="article" title="Article" text="Everything under the fares overview, top to bottom. Fares come from Cab fares, not from here.">
            <CabBlocks path={["blocks"]} tours={tours} />
          </EditorSectionCard>

          <SeoSection />
        </>
      )}
    </ContentEditor>
  );
}

const BOX_TABS = [
  ["", "As on /cars/ (Outstation, nothing filled in)"],
  ["outstation", "Outstation"],
  ["sightseeing", "Sightseeing"],
  ["airport", "Airport"],
  ["hourly", "Hourly"],
] as const;

/**
 * How the Cabs search form at the top of the page opens (saved with the page's Save).
 * A page that belongs to a route in Cab fares always opens on that route, so it only
 * gets a note.
 */
function BookingBoxFields({ route }: { route: string | null }) {
  const { data, set, disabled } = useEditor();
  if (route) {
    return (
      <p className="text-[0.9rem] text-moss sm:col-span-2">
        Cabs search form: opens on the route <span className="font-medium text-ink">{route}</span>, because this page belongs to that route in Cab fares. Change it in Cab fares → Routes.
      </p>
    );
  }
  const box = (data as CabPageForm).bookingBox;
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="booking-box-tab" className={labelClass}>
          Cabs search form opens on
        </label>
        <select
          id="booking-box-tab"
          value={box?.tab ?? ""}
          disabled={disabled}
          onChange={(e) => {
            const tab = e.target.value as CabBookingBox["tab"] | "";
            set(["bookingBox"], tab ? { tab, ...(tab === "airport" ? { dir: "from" } : {}) } : null);
          }}
          className={`${inputClass(false)} appearance-auto`}
        >
          {BOX_TABS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="text-[0.85rem] text-moss">What is chosen and filled in when a visitor arrives. It also tells destinations where this cab goes (airport, city).</span>
      </div>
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
      {box?.tab === "outstation" || box?.tab === "airport" ? (
        <>
          <Text path={["bookingBox", "from"]} label="Pickup filled in" optional maxLength={100} />
          <Text path={["bookingBox", "to"]} label="Drop filled in" optional maxLength={100} />
        </>
      ) : null}
      {box?.tab === "hourly" ? <Text path={["bookingBox", "city"]} label="City filled in" optional maxLength={100} /> : null}
    </>
  );
}
