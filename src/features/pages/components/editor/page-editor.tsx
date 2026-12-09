"use client";

/**
 * The page edit form (the old-site pages in the database, MOVE_PLAN.md): address, title
 * (the h1), search engine fields, hero photo and the page's blocks. The shared frame
 * (action bar, save / publish, section menu, error list, leave warning) is ContentEditor;
 * this file lays out the fields, the "Change address" box and the warning shown before
 * a page that others link to is unpublished.
 */
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { FIXED_PAGE_CATEGORIES } from "@/content/pages/categories";
import { pageSchema, type Page } from "@/content/pages/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { FieldShell, fieldId, getAt, LongText, Select, Text, useEditor } from "@/features/admin-shell/components/form-kit";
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

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["title", "path", "category", "layout", "lastUpdated"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "hero", title: "Top of the page", roots: ["hero"] },
  { id: "content", title: "Content", roots: ["blocks", "body"] },
];

const NAMES: Record<string, string> = {
  path: "Address", hero: "Hero photo", description: "Description", robots: "Robots", blocks: "Block", content: "Text",
  items: "Item", head: "Header row", rows: "Row", caption: "Caption", slugs: "Tour", level: "Size", place: "Place",
  layout: "Cards", body: "Content", price: "Price", lines: "Extras", cta: "Button text", category: "Kind of page",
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

export function PageEditor({ initial, canEdit, tours }: { initial: AdminPage | null; canEdit: boolean; tours: readonly Option[] }) {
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
      sections={SECTIONS}
      names={NAMES}
      beforeUnpublish={initial && !fixed ? () => unpublishWarning(`${API}${initial.id}/links/`) : undefined}
    >
      {({ data, isNew, dirty, version }) => (
        <>
          <EditorSectionCard id="basics" title="Basics">
            <Text path={["title"]} label="Title" wide hint="The big heading on the page (h1) and the breadcrumb." />
            {isNew ? (
              <Text path={["path"]} label="Address" wide placeholder="/meghalaya-winter-packages/" hint="The whole address, with / at both ends. Small letters, numbers and dashes. Can be changed later (the old one then redirects)." />
            ) : fixed ? (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{data.path}</span> (fixed: {company ? "the footer links" : "the header and footer link"} to it)
              </p>
            ) : (
              <AddressBox id={initial!.id} path={data.path} version={version} dirty={dirty} canEdit={canEdit} />
            )}
            {data.category === "legal" ? <LastUpdatedField /> : null}
            {company ? null : isNew ? (
              <Select path={["category"]} label="Kind of page" wide options={KINDS} hint="Where it is listed in the admin and, for guides, on the home page later. Guides need a hero photo. Fixed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Kind of page: <span className="font-medium text-ink">{CATEGORY_LABELS[data.category]}</span>
              </p>
            )}
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
          </EditorSectionCard>

          <EditorSectionCard id="hero" title="Top of the page" text="The dark panel with the breadcrumb and the title.">
            <HeroFields />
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
        </>
      )}
    </ContentEditor>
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
        <PhotoButtons disabled={disabled} onPick={(photo) => set(["hero"], (current: { src: string; alt: string } | null | undefined) => ({ src: photo.url, alt: photo.alt || current?.alt || "" }))} />
      </div>
      {field("src", "Hero photo address", "Behind the title, darkened. Also the photo in link previews. Choose or upload a photo, or type an address. Empty both boxes for a plain dark panel.")}
      {field("alt", "Photo description", "For screen readers. Can stay empty: the photo is decoration.")}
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
