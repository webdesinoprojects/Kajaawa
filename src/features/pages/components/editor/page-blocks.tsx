"use client";

/**
 * The block kinds a page uses (`PageBlock` in src/content/pages/schema.ts), for the
 * shared article editor, besides headings and text. Tables, FAQs and photos are the
 * same as on cab pages (cab-blocks.tsx); tour cards, link cards, buttons and vehicles
 * are the pages' own.
 */
import type { PageBlock } from "@/content/pages/schema";
import { ArticleEditor, shorten, type BlockKind } from "@/features/admin-shell/components/article-editor";
import { FieldShell, fieldId, getAt, Lines, List, PhotoField, Row, Text, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass } from "@/features/admin-shell/components/ui";
import { cabBlockKinds } from "@/features/cabs/components/editor/cab-blocks";
import { ADDED_BETWEEN } from "@/features/sections/components/added-sections-editor";
import { TourPicker } from "./tour-picker";

type Of<T extends PageBlock["type"]> = Extract<PageBlock, { type: T }>;
type Option = { value: string; label: string };

/** The kinds pages share with cab pages, in the order the "Add" menu shows them. */
const SHARED = ["table", "faq", "image"];

const LAYOUTS: Option[] = [
  { value: "rail", label: "A row of small cards" },
  { value: "package", label: "Big cards with route and description (package list)" },
];

export function pageBlockKinds(tours: readonly Option[]): readonly BlockKind[] {
  const tourLabel = (slug: string) => tours.find((t) => t.value === slug)?.label ?? slug;
  const shared = cabBlockKinds(tours).filter((k) => SHARED.includes(k.type));
  return [
    {
      type: "tours",
      label: "Tour cards",
      make: (): Of<"tours"> => ({ type: "tours", layout: "rail", slugs: [] }),
      summary: (b: Of<"tours">) =>
        shorten(`${b.layout === "package" ? "Big cards" : "Cards"}${b.title ? ` · ${b.title}` : ""}: ${b.slugs.map(tourLabel).join(" · ") || "no tours"}`),
      fields: (path) => <ToursFields path={path} tours={tours} />,
    },
    {
      type: "cards",
      label: "Page cards",
      make: (): Of<"cards"> => ({ type: "cards", items: [] }),
      summary: (b: Of<"cards">) => shorten(`${b.title ? `${b.title}: ` : ""}${b.items.map((c) => c.title).join(" · ") || "no cards"}`),
      fields: (path) => (
        <>
          <Text path={[...path, "title"]} label="Heading" optional wide hint="Shown above the cards." />
          <List
            path={[...path, "items"]}
            label="Cards"
            hint="Small cards that link to other pages (another package list, a guide…). A card to a page that isn't published is hidden."
            make={() => ({ title: "", href: "", image: null })}
            addLabel="Add card"
            title={(c: { title: string; href: string }) => c.title || c.href || "New card"}
          >
            {(p) => (
              <>
                <Row>
                  <Text path={[...p, "title"]} label="Title" placeholder="Shillong Tour Packages" />
                  <Text path={[...p, "href"]} label="Address" placeholder="/shillong-tour-packages/" />
                </Row>
                <PhotoField path={[...p, "image"]} nullable hint="Empty shows a plain placeholder." />
              </>
            )}
          </List>
        </>
      ),
    },
    ...shared,
    {
      type: "button",
      label: "Button",
      make: (): Of<"button"> => ({ type: "button", label: "", href: "" }),
      summary: (b: Of<"button">) => shorten(`${b.label} → ${b.href}`),
      fields: (path) => (
        <Row>
          <Text path={[...path, "label"]} label="Text" placeholder="Send Enquiry" />
          <Text path={[...path, "href"]} label="Address" placeholder="/contact-us/ or tel:+91…" />
        </Row>
      ),
    },
    {
      type: "vehicles",
      label: "Vehicle cards (taxi pages)",
      make: (): Of<"vehicles"> => ({ type: "vehicles", items: [] }),
      summary: (b: Of<"vehicles">) => shorten(b.items.map((v) => `${v.name} ${v.price}`).join(" · ") || "no vehicles"),
      fields: (path) => (
        <>
          <Text path={[...path, "title"]} label="Heading" optional wide />
          <List
            path={[...path, "items"]}
            label="Vehicles"
            make={() => ({ name: "", image: null, price: "", lines: [] as string[], cta: "Book Now" })}
            addLabel="Add vehicle"
            title={(v: { name: string; price: string }) => [v.name, v.price].filter(Boolean).join(" · ") || "New vehicle"}
          >
            {(p) => (
              <>
                <Row>
                  <Text path={[...p, "name"]} label="Name" placeholder="Hatchback" />
                  <Text path={[...p, "price"]} label="Price" placeholder="₹2,500" />
                </Row>
                <PhotoField path={[...p, "image"]} nullable />
                <Lines path={[...p, "lines"]} label="Extras" rows={3} />
                <Text path={[...p, "cta"]} label="Button text" />
              </>
            )}
          </List>
        </>
      ),
    },
  ] satisfies readonly BlockKind[];
}

/** A tour-card block: its heading, how the cards look, the place on big cards, and the tours. */
function ToursFields({ path, tours }: { path: Path; tours: readonly Option[] }) {
  const { data, set, disabled } = useEditor();
  const big = getAt(data, [...path, "layout"]) === "package";
  const layoutId = `${fieldId(path)}-layout`;
  return (
    <>
      <Text path={[...path, "title"]} label="Heading" optional wide hint="Shown above the cards. The main tour list of a package page has none." />
      <FieldShell id={layoutId} label="Cards" wide>
        <select
          id={layoutId}
          value={big ? "package" : "rail"}
          disabled={disabled}
          onChange={(e) =>
            // Only big cards show a place: switching to small cards drops it.
            set(path, (block: Of<"tours">) => {
              const next: Of<"tours"> = { ...block, layout: e.target.value === "package" ? "package" : "rail" };
              if (next.layout !== "package") delete next.place;
              return next;
            })
          }
          className={`${inputClass(false)} appearance-auto`}
        >
          {LAYOUTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </FieldShell>
      {big ? (
        <Text
          path={[...path, "place"]}
          label="Place on every card"
          optional
          wide
          placeholder="Meghalaya"
          hint="Shown next to the duration on each big card. The route, description and icons come from each tour (its Card section)."
        />
      ) : null}
      <TourPicker path={[...path, "slugs"]} tours={tours} />
    </>
  );
}

/** A page's blocks: everything under the title, top to bottom. */
export function PageBlocks({ path, tours, addSections = false }: { path: Path; tours: readonly Option[]; /** Lets staff add sections between the headings. */ addSections?: boolean }) {
  return <ArticleEditor path={path} kinds={pageBlockKinds(tours)} between={addSections ? ADDED_BETWEEN : undefined} hint="Click a heading to edit everything under it. The page's title is set above; lists of links go in the Links section, below." />;
}
