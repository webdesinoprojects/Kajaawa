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
import { pageSchema, type Page } from "@/content/pages/schema";
import { ContentEditor, EditorSectionCard, type EditorSection, type EditorTab } from "@/features/admin-shell/components/content-editor";
import { FieldShell, fieldId, getAt, LongText, Select, SharePhotoField, Text, useEditor } from "@/features/admin-shell/components/form-kit";
import { errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import { CATEGORY_LABELS, issueFields, PAGE_LIST_KINDS } from "../../pages-admin.schema";
import type { AdminPage } from "../../pages-admin.types";
import type { ApiBody } from "@/server/utils/api-response";
import { PhotoButtons } from "@/features/media/components/photo-buttons";
import { BodyEditor } from "@/features/blog/components/editor/body-editor";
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
  { tab: "page", id: "hero", title: "Top of the page", roots: ["title", "lastUpdated", "hero", "bookingBox"] },
  { tab: "page", id: "content", title: "Content", roots: ["blocks", "body"] },
  { tab: "settings", id: "basics", title: "Page address", roots: ["path", "category", "layout"] },
  { tab: "settings", id: "home", title: "On the home page", roots: ["home"] },
  { tab: "settings", id: "seo", title: "Search engines", roots: ["seo"] },
];

const NAMES: Record<string, string> = {
  path: "Address", hero: "Hero photo", description: "Description", robots: "Robots", blocks: "Block", content: "Text", src: "Photo address", alt: "Description",
  items: "Item", head: "Header row", rows: "Row", caption: "Caption", slugs: "Tour", level: "Size", place: "Place",
  layout: "Cards", body: "Content", bookingBox: "Cabs search form", tab: "Opens on", trip: "Trip", dir: "Direction", from: "Pickup filled in", to: "Drop filled in", city: "City filled in", loc: "Location", price: "Price", lines: "Extras", cta: "Button text", category: "Kind of page",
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
});

const checkPageData = (data: Page) => {
  // The layout follows the kind (the server does the same): only taxi pages use the taxi layout.
  const parsed = pageSchema.safeParse({ ...data, layout: data.category === "taxi" ? "taxi" : "standard" });
  return parsed.success ? null : issueFields(parsed.error);
};

export function PageEditor({
  initial,
  canEdit,
  tours,
  boxLocations = [],
  homeRows = [],
}: {
  initial: AdminPage | null;
  canEdit: boolean;
  tours: readonly Option[];
  /** Taxi pages: the sightseeing locations in Cab fares. */
  boxLocations?: readonly Option[];
  /** The home page's photo-card rows (Admin → Home page), which this page can tick. */
  homeRows?: readonly HomeRowOption[];
}) {
  // Fixed (locked) pages stay published and keep their address: no publish buttons, no address change.
  // Company and legal pages also have their own screen and no kind; the 4 taxi pages stay in Pages.
  const fixed = Boolean(initial?.locked);
  const company = Boolean(initial && FIXED_PAGE_CATEGORIES.includes(initial.page.category));
  return (
    <ContentEditor<Page>
      bodyKey="page"
      api={API}
      adminPath={company ? ADMIN_PATHS.companyPages : ADMIN_PATHS.pages}
      fixed={fixed}
      publicPath={(path) => path}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.page }}
      blank={blankPage}
      check={checkPageData}
      canEdit={canEdit}
      tabs={TABS}
      sections={SECTIONS}
      names={NAMES}
      beforeUnpublish={initial && !fixed ? () => unpublishWarning(`${API}${initial.id}/links/`) : undefined}
    >
      {({ data, isNew, dirty, version }) => (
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
            {data.category === "taxi" ? <TaxiBoxFields locations={boxLocations} /> : null}
          </EditorSectionCard>

          <EditorSectionCard id="content" title="Content" text="Everything under the title, top to bottom.">
            {data.path === "/contact-us/" ? (
              <p className="rounded-xl border border-ink/10 bg-fog/60 p-4 text-[0.9rem] text-moss sm:col-span-2">
                The name, phone number, email and address are shown under this text automatically, from the site&apos;s business details (they must match the Google listing), so they aren&apos;t edited here.
              </p>
            ) : null}
            {/* Company and legal pages are written like a document; the others block by block. */}
            {data.body ? <BodyEditor path={["body"]} tours={tours} label="Page text" /> : <PageBlocks path={["blocks"]} tours={tours} />}
          </EditorSectionCard>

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
              text="Tick the home page rows this page has a card in. The card opens this page. It only shows while the page is published."
            >
              <HomeFields rows={homeRows} />
            </EditorSectionCard>
          )}

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
            <SharePhotoField path={["seo", "image"]} fallback="it uses the hero photo" />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}

type HomeRowOption = { id: string; title: string };
type PageHome = NonNullable<Page["home"]>;

/** The `home` value without empty parts; undefined when nothing is left (on no row, no card text). */
function tidyHome(home: PageHome): PageHome | undefined {
  const next: PageHome = { rows: home.rows };
  if (home.title?.trim()) next.title = home.title;
  if (home.image?.trim()) next.image = home.image;
  return next.rows.length || next.title || next.image ? next : undefined;
}

/**
 * The home page rows this page ticks, and its card there (decided 15 Dec 2026): its own
 * title and hero photo unless a shorter title or another photo is typed here. A ticked row
 * that was removed from the home page still shows, so it can be unticked.
 */
function HomeFields({ rows }: { rows: readonly HomeRowOption[] }) {
  const { data, set, errors, disabled } = useEditor();
  const home = getAt(data, ["home"]) as PageHome | undefined;
  const ticked = home?.rows ?? [];
  const pageTitle = (getAt(data, ["title"]) as string | undefined) ?? "";
  const heroSrc = (getAt(data, ["hero", "src"]) as string | undefined) ?? "";
  const update = (patch: Partial<PageHome>) => set(["home"], (current: PageHome | undefined) => tidyHome({ rows: [], ...current, ...patch }));
  const toggle = (id: string) => update({ rows: ticked.includes(id) ? ticked.filter((r) => r !== id) : [...ticked, id] });
  const all = [...rows, ...ticked.filter((id) => !rows.some((r) => r.id === id)).map((id) => ({ id, title: `Removed row (${id})` }))];
  const rowsError = errors["home.rows"] ?? errors.home;
  const titleId = fieldId(["home", "title"]);
  const imageId = fieldId(["home", "image"]);

  return (
    <>
      <fieldset className="flex flex-col gap-2 sm:col-span-2">
        <legend className={`${labelClass} mb-2`}>Show on the home page in</legend>
        {all.length ? (
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {all.map((row) => (
              <label key={row.id} className="flex cursor-pointer items-center gap-3 text-[0.95rem]">
                <input type="checkbox" checked={ticked.includes(row.id)} disabled={disabled} onChange={() => toggle(row.id)} className="size-4 accent-river" />
                {row.title}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-[0.9rem] text-moss">The home page has no photo-card rows. Add them on Admin → Home page.</p>
        )}
        <p className="text-[0.85rem] text-moss">The rows and their order are on Admin → Home page. A newly ticked page shows first in its row until it is arranged there.</p>
        {rowsError ? <p className="text-[0.85rem] text-alert">{rowsError}</p> : null}
      </fieldset>

      <FieldShell id={titleId} label="Home card title (optional)" hint="Leave empty to use the page's title. Type a shorter one if the title is too long for a card." error={errors["home.title"]} wide>
        <input
          id={titleId}
          value={home?.title ?? ""}
          placeholder={pageTitle}
          maxLength={80}
          disabled={disabled}
          onChange={(e) => update({ title: e.target.value })}
          aria-invalid={Boolean(errors["home.title"])}
          className={inputClass(Boolean(errors["home.title"]))}
        />
      </FieldShell>

      <div className="sm:col-span-2">
        <PhotoButtons disabled={disabled} onPick={(photo) => update({ image: photo.url })} />
      </div>
      <FieldShell id={imageId} label="Home card photo address (optional)" hint="Leave empty to use the hero photo (on the Page content tab). Choose or upload a photo only if the card should show a different one." error={errors["home.image"]} wide>
        <input
          id={imageId}
          value={home?.image ?? ""}
          placeholder={heroSrc}
          disabled={disabled}
          onChange={(e) => update({ image: e.target.value })}
          aria-invalid={Boolean(errors["home.image"])}
          className={inputClass(Boolean(errors["home.image"]))}
        />
      </FieldShell>
    </>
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

/** The hero photo: a path and its description, or none (null: a plain dark panel). */
function HeroFields() {
  const { data, set, errors, disabled } = useEditor();
  const hero = getAt(data, ["hero"]) as { src: string; alt: string } | null | undefined;
  const change = (part: "src" | "alt", value: string) =>
    set(["hero"], (current: { src: string; alt: string } | null | undefined) => {
      const next = { src: current?.src ?? "", alt: current?.alt ?? "", [part]: value };
      // Both boxes empty: no photo.
      return next.src === "" && next.alt === "" ? null : next;
    });
  const field = (part: "src" | "alt", label: string, hint: string) => {
    const id = fieldId(["hero", part]);
    const error = errors[`hero.${part}`] ?? (part === "src" ? errors.hero : undefined);
    return (
      <FieldShell id={id} label={label} hint={hint} error={error} wide>
        <input id={id} value={hero?.[part] ?? ""} disabled={disabled} onChange={(e) => change(part, e.target.value)} aria-invalid={Boolean(error)} className={inputClass(Boolean(error))} />
      </FieldShell>
    );
  };
  return (
    <>
      <div className="sm:col-span-2">
        <PhotoButtons disabled={disabled} onPick={(photo) => set(["hero"], (current: { src: string; alt: string } | null | undefined) => ({ ...(current ?? {}), src: photo.url, alt: "" }))} />
      </div>
      {field("src", "Hero photo address", "Behind the title, darkened. Also the photo in link previews. Choose or upload a photo, or type an address. Empty both boxes for a plain dark panel.")}
      {field("alt", "Description on this page (optional)", "Leave empty to use the photo's description from the Gallery. Type here only to say something different on this page.")}
    </>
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
 * page. Place names must match Cab fares (cities, airports), or the form can't price them.
 */
function TaxiBoxFields({ locations }: { locations: readonly Option[] }) {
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
        <span className="text-[0.85rem] text-moss">What is chosen and filled in when a visitor arrives. Names must match Cab fares.</span>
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
      {box?.tab === "outstation" || box?.tab === "airport" ? (
        <>
          <Text path={["bookingBox", "from"]} label="Pickup filled in" optional maxLength={100} placeholder={box.tab === "airport" && box.dir !== "to" ? "Shillong Airport (Umroi)" : "Shillong"} />
          <Text path={["bookingBox", "to"]} label="Drop filled in" optional maxLength={100} hint="Empty: the visitor chooses." />
        </>
      ) : null}
      {box?.tab === "sightseeing" ? <Select path={["bookingBox", "loc"]} label="Location" optional options={locations} /> : null}
      {box?.tab === "hourly" ? <Text path={["bookingBox", "city"]} label="City filled in" optional maxLength={100} /> : null}
    </>
  );
}
