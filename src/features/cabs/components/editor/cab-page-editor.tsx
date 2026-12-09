"use client";

/**
 * The cab page edit forms: a /cars/<slug>/ page (CabPageEditor) and the /cars/ page
 * itself (CabIndexEditor). Both are a title (the h1), search engine fields, a hero
 * photo and the article's blocks. The shared frame (action bar, save / publish, section
 * menu, error list, leave warning) is ContentEditor; this file only lays out the fields.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { cabIndexSchema, cabPageSchema, type CabIndexPage, type CabPage } from "@/content/cabs/schema";
import { cabPath } from "@/content/cabs/slugs";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { LongText, PhotoField, Text } from "@/features/admin-shell/components/form-kit";
import { unpublishWarning } from "@/features/pages/components/editor/unpublish-warning";
import { issueFields } from "../../cab-pages-admin.schema";
import type { AdminCabIndex, AdminCabPage } from "../../cab-pages-admin.types";
import { CabBlocks } from "./cab-blocks";

type Option = { value: string; label: string };

const SECTIONS: readonly EditorSection[] = [
  { id: "basics", title: "Basics", roots: ["title", "slug"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
  { id: "hero", title: "Top of the page", roots: ["heroImage"] },
  { id: "article", title: "Article", roots: ["blocks"] },
];

const NAMES: Record<string, string> = {
  heroImage: "Hero photo", description: "Description", blocks: "Block", content: "Text", items: "Item", head: "Header row",
  rows: "Row", caption: "Caption", slugs: "Tour", columns: "Column", stops: "Stops", days: "Day", marker: "Marker",
  duration: "Duration", number: "Number", route: "Route", level: "Size",
};

const blankPage = (): CabPage => ({ slug: "", seo: { title: "", description: "" }, title: "", heroImage: null, blocks: [] });

/** The fields both forms share: everything but the address. */
function Fields({ tours, isIndex }: { tours: readonly Option[]; isIndex?: boolean }) {
  return (
    <>
      <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show.">
        <Text path={["seo", "title"]} label="Page title" wide maxLength={70} hint="About 60 characters show in Google." />
        <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={160} hint="About 160 characters at most." />
      </EditorSectionCard>

      <EditorSectionCard id="hero" title="Top of the page" text={`The dark panel with the title and the booking form${isIndex ? "" : " (opened on this route when the booking system knows it)"}.`}>
        <PhotoField path={["heroImage"]} label="Hero photo" nullable hint="Behind the title, darkened. Also the photo in link previews. Empty shows a plain dark panel." />
      </EditorSectionCard>

      <EditorSectionCard id="article" title="Article" text="Everything under the booking form, top to bottom. Fares come from the booking system, not from here.">
        <CabBlocks path={["blocks"]} tours={tours} />
      </EditorSectionCard>
    </>
  );
}

const checkPage = (data: CabPage) => {
  const parsed = cabPageSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function CabPageEditor({ initial, canEdit, tours }: { initial: AdminCabPage | null; canEdit: boolean; tours: readonly Option[] }) {
  return (
    <ContentEditor<CabPage>
      bodyKey="page"
      api={`${ADMIN_API}/cab-pages/`}
      adminPath={ADMIN_PATHS.cabPages}
      publicPath={cabPath}
      initial={initial && { id: initial.id, slug: initial.slug, status: initial.status, version: initial.version, data: initial.page }}
      blank={blankPage}
      check={checkPage}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
      beforeUnpublish={initial ? () => unpublishWarning(`${ADMIN_API}/cab-pages/${initial.id}/links/`) : undefined}
    >
      {({ data, isNew }) => (
        <>
          <EditorSectionCard id="basics" title="Basics">
            <Text path={["title"]} label="Title" wide hint="The big heading on the page (h1), in the breadcrumb, and on destination cab cards." />
            {isNew ? (
              <Text path={["slug"]} label="Address" wide hint="The end of the page address: /cars/<this>/. Small letters, numbers and dashes. Can't be changed after adding." />
            ) : (
              <p className="text-[0.9rem] text-moss sm:col-span-2">
                Address: <span className="font-mono text-ink">{cabPath(data.slug)}</span> (fixed)
              </p>
            )}
          </EditorSectionCard>
          <Fields tours={tours} />
        </>
      )}
    </ContentEditor>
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
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <>
          <EditorSectionCard id="basics" title="Basics">
            <Text path={["title"]} label="Title" wide hint="The big heading on /cars/ (h1)." />
            <p className="text-[0.9rem] text-moss sm:col-span-2">
              Address: <span className="font-mono text-ink">/cars/</span> (fixed). Under the booking form this page also shows the cab types and fares from the booking system.
            </p>
          </EditorSectionCard>
          <Fields tours={tours} isIndex />
        </>
      )}
    </ContentEditor>
  );
}
