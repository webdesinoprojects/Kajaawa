"use client";

/**
 * Admin → Home page: everything on the home page that can be edited, top to bottom in
 * the page's own order (MOVE_PLAN.md 13.3). The order itself is fixed (decision 10.36).
 */
import Link from "next/link";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { homeSchema, type HomeSettings } from "@/content/settings/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { FieldShell, fieldId, getAt, ImageFields, Lines, List, LongText, PhotoField, Row, Text, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { TourPicker } from "@/features/pages/components/editor/tour-picker";
import type { AdminSetting, HomeOptions, LinkablePage } from "../settings-admin.types";

const SECTIONS: readonly EditorSection[] = [
  { id: "top", title: "Top of the page", roots: ["headline", "heroPhotos"] },
  { id: "intro", title: "Intro", roots: ["intro", "introPhotos"] },
  { id: "tours", title: "Tour rows", roots: ["tourRows"] },
  { id: "day", title: "Day tours", roots: ["dayTours"] },
  { id: "guides", title: "Guide sections", roots: ["guideTitles"] },
  { id: "cards", title: "Page cards", roots: ["pageRows"] },
  { id: "cabs", title: "Cab services", roots: ["cabServices"] },
  { id: "seo", title: "Search engines", roots: ["seo"] },
];

const NAMES: Record<string, string> = {
  headline: "Headline", heroPhotos: "Top photo", intro: "Intro", introPhotos: "Intro photo", tourRows: "Tour row", tours: "Tour",
  dayTours: "Day tours", pageRows: "Card row", cards: "Card", cabServices: "Cab services", links: "Link", guideTitles: "Guide section",
  tourism: "Tourism title", placesToVisit: "Places title", thingsToDo: "Things to do title", description: "Description",
};

const check = (data: HomeSettings) => {
  const parsed = homeSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

/** Choose a page. `fill`: when chosen, empty boxes beside it take the page's title (and photo). */
function PagePicker({ path, pages, fill }: { path: Path; pages: LinkablePage[]; fill: { title: Path; image?: Path } }) {
  const { data, set, errors, disabled } = useEditor();
  const value = (getAt(data, path) as string | undefined) ?? "";
  const id = fieldId(path);
  const error = errors[path.join(".")];
  return (
    <FieldShell id={id} label="Page" error={error} wide>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        className={inputClass(Boolean(error))}
        onChange={(e) => {
          const page = pages.find((p) => p.value === e.target.value);
          set(path, e.target.value);
          if (!page) return;
          if (!getAt(data, fill.title)) set(fill.title, page.title.slice(0, 80));
          if (fill.image && !getAt(data, fill.image)) set(fill.image, page.image);
        }}
      >
        <option value="">Choose a page…</option>
        {value && !pages.some((p) => p.value === value) ? <option value={value}>{value}</option> : null}
        {pages.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function HomeEditor({ initial, canEdit, options }: { initial: AdminSetting<HomeSettings>; canEdit: boolean; options: HomeOptions }) {
  return (
    <ContentEditor<HomeSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/home/`}
      adminPath={ADMIN_PATHS.homePage}
      publicPath={() => "/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <>
          <p className="rounded-2xl border border-ink/10 bg-white px-5 py-4 text-[0.92rem] text-moss">
            The tour list page (<span className="font-mono">/tours/</span>) has its own screen:{" "}
            <Link href={ADMIN_PATHS.toursPage} className="font-medium text-river hover:underline">
              edit its heading and search text
            </Link>
            .
          </p>

          <EditorSectionCard id="top" title="Top of the page" text="The big heading and the three photos beside it. The background film is fixed.">
            <Row>
              {["Line 1", "Line 2 (indented)", "Line 3 (narrow)", "Line 4 (green)"].map((label, i) => (
                <Text key={label} path={["headline", i]} label={label} maxLength={18} />
              ))}
            </Row>
            {["Large photo", "Small photo, left", "Small photo, right"].map((label, i) => (
              <ImageFields key={label} path={["heroPhotos", i]} label={label} />
            ))}
          </EditorSectionCard>

          <EditorSectionCard id="intro" title="Intro" text="The first paragraph sits under the big heading, the second is the large statement, the rest follow it.">
            <Lines path={["intro"]} label="Paragraphs" paragraphs rows={14} />
            <ImageFields path={["introPhotos", 0]} label="Side photo, left" />
            <ImageFields path={["introPhotos", 1]} label="Side photo, right" />
          </EditorSectionCard>

          <EditorSectionCard id="tours" title="Tour rows" text="The tabs of tour cards. Each card shows the tour's own photo, title, duration and price; draft tours stay hidden.">
            <List path={["tourRows"]} label="Rows" make={() => ({ title: "", tours: [] as string[] })} addLabel="Add row" title={(r: { title: string }) => r.title || "New row"}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Row title" wide />
                  <TourPicker path={[...p, "tours"]} tours={options.tours} />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="day" title="Day tours" text="The single-activity tours, in their own dark green section.">
            <Text path={["dayTours", "title"]} label="Section title" wide />
            <TourPicker path={["dayTours", "tours"]} tours={options.tours} />
          </EditorSectionCard>

          <EditorSectionCard id="guides" title="Guide sections" text="These fill themselves: every published guide of that kind. Only the titles are edited.">
            <Text path={["guideTitles", "tourism"]} label="Tourism guides" wide />
            <Text path={["guideTitles", "placesToVisit"]} label="Places to visit" wide />
            <Text path={["guideTitles", "thingsToDo"]} label="Things to do" wide />
          </EditorSectionCard>

          <EditorSectionCard id="cards" title="Page cards" text="Rows of photo cards that open other pages. Each card has its own short title and photo; a card for an unpublished page is hidden.">
            <List path={["pageRows"]} label="Rows" make={() => ({ title: "", cards: [] })} addLabel="Add row" title={(r: { title: string }) => r.title || "New row"}>
              {(p) => (
                <>
                  <Text path={[...p, "title"]} label="Row title" wide />
                  <List
                    path={[...p, "cards"]}
                    label="Cards"
                    make={() => ({ title: "", href: "", image: null })}
                    addLabel="Add card"
                    title={(c: { title: string; href: string }) => c.title || c.href || "New card"}
                  >
                    {(c) => (
                      <>
                        <PagePicker path={[...c, "href"]} pages={options.pages} fill={{ title: [...c, "title"], image: [...c, "image"] }} />
                        <Text path={[...c, "title"]} label="Title on the card" wide />
                        <PhotoField path={[...c, "image"]} nullable hint="Empty shows a plain placeholder." />
                      </>
                    )}
                  </List>
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="cabs" title="Cab services" text="The list of routes at the bottom of the page. A link to an unpublished page is hidden.">
            <Text path={["cabServices", "title"]} label="Section title" wide />
            <List path={["cabServices", "links"]} label="Links" make={() => ({ label: "", href: "" })} addLabel="Add link" title={(l: { label: string; href: string }) => l.label || l.href || "New link"}>
              {(p) => (
                <>
                  <PagePicker path={[...p, "href"]} pages={options.pages} fill={{ title: [...p, "label"] }} />
                  <Text path={[...p, "label"]} label="Link text" wide />
                </>
              )}
            </List>
          </EditorSectionCard>

          <EditorSectionCard id="seo" title="Search engines" text="What Google and link previews show for the home page.">
            <Text path={["seo", "title"]} label="Page title" wide maxLength={200} hint="About 60 characters show in Google." />
            <LongText path={["seo", "description"]} label="Description" rows={3} maxLength={500} hint="About 160 characters show." />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
  );
}
