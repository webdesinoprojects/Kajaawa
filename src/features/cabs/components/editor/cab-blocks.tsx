"use client";

/**
 * The block kinds a cab page's article uses (`CabBlock` in src/content/cabs/schema.ts),
 * for the shared block editor. The /cars/ page uses the same kinds.
 *
 * Cab tables differ from tour tables: a cell can be merged across columns or rows, and
 * a table can have more than one header row. CabTableGrid lays the cells out the way
 * the website does and keeps every merge as it is.
 */
import { useId } from "react";
import type { CabBlock, CabTableCell } from "@/content/cabs/schema";
import { BlockList, InlineLines, InlineText, runsText, shorten, type BlockKind } from "@/features/admin-shell/components/block-editor";
import { FieldShell, fieldId, getAt, IconButton, Lines, List, LongText, Optional, pathKey, PhotoField, Row, Select, Text, Toggle, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { inputClass, labelClass, secondaryButton } from "@/features/admin-shell/components/ui";
import { useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { CrossIcon, PlusIcon } from "@/ui/icons";

type Of<T extends CabBlock["type"]> = Extract<CabBlock, { type: T }>;
type Option = { value: string; label: string };

/** The block kinds, with `tours` (every tour, drafts marked) for the tour rails. */
export function cabBlockKinds(tours: readonly Option[]): readonly BlockKind[] {
  const tourLabel = (slug: string) => tours.find((t) => t.value === slug)?.label ?? (slug || "Choose a tour");
  return [
    {
      type: "heading",
      label: "Heading",
      make: (): Of<"heading"> => ({ type: "heading", level: 2, text: "" }),
      summary: (b: Of<"heading">) => shorten(`h${b.level} · ${b.text}`),
      fields: (path) => (
        <Row>
          <Text path={[...path, "text"]} label="Heading" />
          <LevelSelect path={[...path, "level"]} />
        </Row>
      ),
    },
    {
      type: "p",
      label: "Paragraph",
      make: (): Of<"p"> => ({ type: "p", content: [] }),
      summary: (b: Of<"p">) => shorten(runsText(b.content)),
      fields: (path) => <InlineText path={[...path, "content"]} label="Text" />,
    },
    {
      type: "list",
      label: "List",
      make: (): Of<"list"> => ({ type: "list", ordered: false, items: [] }),
      summary: (b: Of<"list">) => shorten(`${b.items.length} items: ${b.items.map(runsText).join(" · ")}`),
      fields: (path) => (
        <>
          <InlineLines path={[...path, "items"]} label="Items" />
          <Toggle path={[...path, "ordered"]} label="Numbered list" hint="Shows 01, 02… instead of bullets." />
        </>
      ),
    },
    {
      type: "table",
      label: "Table",
      make: (): Of<"table"> => ({ type: "table", head: [[{ text: "" }, { text: "" }]], rows: [[{ text: "" }, { text: "" }]] }),
      summary: (b: Of<"table">) => shorten(`${b.caption ? `${b.caption}: ` : ""}${(b.head[0] ?? []).map((c) => c.text).join(" | ")} (${b.rows.length} rows)`),
      fields: (path) => (
        <>
          <Text path={[...path, "caption"]} label="Caption" optional wide hint="Optional. Shown in a dark bar above the table." />
          <CabTableGrid path={path} />
        </>
      ),
    },
    {
      type: "faq",
      label: "FAQs",
      make: (): Of<"faq"> => ({ type: "faq", items: [{ question: "", answer: [] }] }),
      summary: (b: Of<"faq">) => shorten(`${b.items.length} questions: ${b.items.map((q) => q.question).join(" · ")}`),
      fields: (path) => (
        <List path={[...path, "items"]} label="Questions" make={() => ({ question: "", answer: [] })} addLabel="Add question" title={(q: { question: string }) => q.question || "New question"}>
          {(p) => (
            <>
              <Text path={[...p, "question"]} label="Question" wide />
              <InlineText path={[...p, "answer"]} label="Answer" />
            </>
          )}
        </List>
      ),
    },
    {
      type: "links",
      label: "Links",
      make: (): Of<"links"> => ({ type: "links", title: "", items: [] }),
      summary: (b: Of<"links">) => shorten(`${b.title ? `${b.title}: ` : ""}${b.items.map((l) => l.label).join(" · ")}`),
      fields: (path) => (
        <>
          <Text path={[...path, "title"]} label="Heading" optional wide />
          <List path={[...path, "items"]} label="Links" make={() => ({ label: "", href: "" })} addLabel="Add link" title={(l: { label: string; href: string }) => l.label || l.href || "New link"}>
            {(p) => (
              <Row>
                <Text path={[...p, "label"]} label="Text" placeholder="Shillong to Dawki Cabs" />
                <Text path={[...p, "href"]} label="Address" placeholder="/cars/shillong-to-dawki-cabs/" />
              </Row>
            )}
          </List>
        </>
      ),
    },
    {
      type: "tours",
      label: "Tour cards",
      make: (): Of<"tours"> => ({ type: "tours", title: "", slugs: [] }),
      summary: (b: Of<"tours">) => shorten(`${b.title ? `${b.title}: ` : ""}${b.slugs.map(tourLabel).join(" · ") || "no tours"}`),
      fields: (path) => (
        <>
          <Text path={[...path, "title"]} label="Heading" optional wide />
          <List path={[...path, "slugs"]} label="Tours" hint="Each card shows the tour's own photo, title, duration and price. Drafts show once published." make={() => ""} addLabel="Add tour" title={tourLabel}>
            {(p) => <Select path={p} label="Tour" wide options={tours} />}
          </List>
        </>
      ),
    },
    {
      type: "image",
      label: "Photo",
      make: (): Of<"image"> => ({ type: "image", src: "", alt: "" }),
      summary: (b: Of<"image">) => shorten(b.caption || b.alt || b.src),
      fields: (path) => (
        <>
          <PhotoField path={[...path, "src"]} altPath={[...path, "alt"]} />
          <Text path={[...path, "alt"]} label="Description on this page (optional)" wide hint="Leave empty to use the photo's description from the Gallery. Type here only to say something different on this page." />
          <Text path={[...path, "caption"]} label="Caption" optional wide />
        </>
      ),
    },
    {
      type: "routes",
      label: "Route columns",
      make: (): Of<"routes"> => ({ type: "routes", columns: [{ title: "", stops: [] }] }),
      summary: (b: Of<"routes">) => shorten(b.columns.map((c) => c.title).join(" · ")),
      fields: (path) => (
        <List path={[...path, "columns"]} label="Columns" make={() => ({ title: "", stops: [] as string[] })} addLabel="Add column" title={(c: { title: string }) => c.title || "New column"}>
          {(p) => (
            <>
              <Text path={[...p, "title"]} label="Title" wide />
              <Lines path={[...p, "stops"]} label="Stops" rows={5} />
            </>
          )}
        </List>
      ),
    },
    {
      type: "trips",
      label: "Sample trips",
      make: (): Of<"trips"> => ({ type: "trips", items: [] }),
      summary: (b: Of<"trips">) => shorten(b.items.map((t) => t.title).join(" · ")),
      fields: (path) => (
        <List
          path={[...path, "items"]}
          label="Trips"
          make={() => ({ number: "", title: "", duration: "", days: [] as { marker: string; title: string; text: string }[] })}
          addLabel="Add trip"
          title={(t: { number: string; title: string }) => [t.number, t.title].filter(Boolean).join(" ") || "New trip"}
        >
          {(p) => (
            <>
              <Row>
                <Text path={[...p, "number"]} label="Number" placeholder="01" />
                <Text path={[...p, "duration"]} label="Duration" placeholder="2 Days" />
              </Row>
              <Text path={[...p, "title"]} label="Title" wide />
              <List path={[...p, "days"]} label="Days" make={() => ({ marker: "", title: "", text: "" })} addLabel="Add day" title={(d: { marker: string; title: string }) => [d.marker, d.title].filter(Boolean).join(": ") || "New day"}>
                {(dp) => (
                  <>
                    <Row>
                      <Text path={[...dp, "marker"]} label="Marker" placeholder="Day 1" />
                      <Text path={[...dp, "title"]} label="Title" />
                    </Row>
                    <LongText path={[...dp, "text"]} label="Text" rows={3} />
                  </>
                )}
              </List>
              <Optional path={[...p, "route"]} label="Show a route line" make={() => ({ label: "Route:", text: "" })}>
                <Text path={[...p, "route", "label"]} label="Label" />
                <Text path={[...p, "route", "text"]} label="Route" />
              </Optional>
            </>
          )}
        </List>
      ),
    },
  ] satisfies readonly BlockKind[];
}

/** A cab page's (or the /cars/ page's) article blocks. */
export function CabBlocks({ path, tours }: { path: Path; tours: readonly Option[] }) {
  return <BlockList path={path} label="Blocks" kinds={cabBlockKinds(tours)} hint="The page's article, top to bottom. The title (h1) is set above." />;
}

/** Heading size: a number in the data, so not form-kit's text Select. */
function LevelSelect({ path }: { path: Path }) {
  const { data, set, errors, disabled } = useEditor();
  const value = Number(getAt(data, path) ?? 2);
  const id = fieldId(path);
  const error = errors[pathKey(path)];
  return (
    <FieldShell id={id} label="Size" error={error}>
      <select id={id} value={value} disabled={disabled} onChange={(e) => set(path, Number(e.target.value))} className={`${inputClass(Boolean(error))} appearance-auto`}>
        <option value={2}>Section heading (h2)</option>
        <option value={3}>Sub-heading (h3)</option>
        <option value={4}>Small heading (h4)</option>
      </select>
    </FieldShell>
  );
}

type Table = { head: CabTableCell[][]; rows: CabTableCell[][] } & Record<string, unknown>;

/** How wide a row is: its cells, counting a merged cell by the columns it covers. */
const rowWidth = (r: CabTableCell[]) => r.reduce((n, c) => n + (c.colSpan ?? 1), 0);
/**
 * Width of a table in columns, taken from its rows (the header only when there are no
 * rows): some copied tables have a header cell marked as wider than the rows under it,
 * and a new row must match the rows, not that header.
 */
const widthOf = (t: Pick<Table, "head" | "rows">) => Math.max(1, ...(t.rows.length ? t.rows : t.head).map(rowWidth));
const blankRow = (n: number): CabTableCell[] => Array.from({ length: n }, () => ({ text: "" }));

/**
 * A cab table's header rows and rows, laid out as on the website (merged cells span
 * their columns and rows). Rows can always be added and removed; columns only when no
 * cell is merged, since a merged cell has no single column to add to or remove from.
 */
function CabTableGrid({ path }: { path: Path }) {
  const { data, set, errors, disabled } = useEditor();
  const head = (getAt(data, [...path, "head"]) as CabTableCell[][] | undefined) ?? [];
  const rows = (getAt(data, [...path, "rows"]) as CabTableCell[][] | undefined) ?? [];
  const merged = [...head, ...rows].some((r) => r.some((c) => (c.colSpan ?? 1) > 1 || (c.rowSpan ?? 1) > 1));
  const cols = widthOf({ head, rows });
  const confirm = useConfirm();
  const headingId = useId();
  const key = pathKey(path);
  const error = Object.entries(errors).find(([k]) => k.startsWith(`${key}.head`) || k.startsWith(`${key}.rows`))?.[1];

  // Each change works on the latest table, so quick clicks in a row all count.
  const update = (change: (t: Table) => Partial<Table>) =>
    set(path, (current: Table | undefined) => {
      const t: Table = { ...(current ?? {}), head: current?.head ?? [], rows: current?.rows ?? [] };
      return { ...t, ...change(t) };
    });
  const setCell = (part: "head" | "rows", r: number, c: number, text: string) =>
    update((t) => ({ [part]: t[part].map((row, i) => (i === r ? row.map((cell, j) => (j === c ? { ...cell, text } : cell)) : row)) }));
  const removeRow = async (part: "head" | "rows", r: number) => {
    const filled = (part === "head" ? head : rows)[r]?.some((c) => c.text.trim());
    if (filled && !(await confirm({ title: `Remove this ${part === "head" ? "header row" : "row"}?`, text: "Its cells go when you save.", confirmLabel: "Remove", danger: true }))) return;
    update((t) => ({ [part]: t[part].filter((_, i) => i !== r) }));
  };
  const removeColumn = async (c: number) => {
    if (cols <= 1) return;
    if (!(await confirm({ title: `Remove column ${c + 1}?`, text: "Every cell in it goes when you save.", confirmLabel: "Remove", danger: true }))) return;
    update((t) => ({ head: t.head.map((r) => r.filter((_, i) => i !== c)), rows: t.rows.map((r) => r.filter((_, i) => i !== c)) }));
  };

  const box = "h-9 w-full min-w-28 rounded-lg border border-ink/15 bg-white px-2.5 text-[0.88rem] focus:border-river focus:outline-none disabled:bg-fog/50";
  const cellView = (part: "head" | "rows", cell: CabTableCell, r: number, c: number) => {
    const Tag = part === "head" ? "th" : "td";
    const spans = [(cell.colSpan ?? 1) > 1 ? `${cell.colSpan} columns` : "", (cell.rowSpan ?? 1) > 1 ? `${cell.rowSpan} rows` : ""].filter(Boolean).join(", ");
    return (
      <Tag key={c} colSpan={cell.colSpan} rowSpan={cell.rowSpan} className="text-left align-top font-normal">
        <input
          id={part === "head" && r === 0 && c === 0 ? fieldId(path) : undefined}
          aria-label={`${part === "head" ? "Header row" : "Row"} ${r + 1}, cell ${c + 1}${spans ? ` (merged: ${spans})` : ""}`}
          title={spans ? `Merged cell: spans ${spans}` : undefined}
          value={cell.text}
          disabled={disabled}
          onChange={(e) => setCell(part, r, c, e.target.value)}
          className={`${box} ${part === "head" ? "font-semibold" : ""} ${spans ? "border-dashed border-river/50 bg-river/5" : ""}`}
        />
      </Tag>
    );
  };
  const rowEnd = (part: "head" | "rows", r: number) => (
    <td className="w-8 align-top">
      {!disabled ? (
        <IconButton label={`Remove ${part === "head" ? "header row" : "row"} ${r + 1}`} danger onClick={() => void removeRow(part, r)}>
          <CrossIcon />
        </IconButton>
      ) : null}
    </td>
  );

  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-2 sm:col-span-2">
      <p id={headingId} className={labelClass}>
        Table <span className="font-normal text-moss">({cols} columns, {head.length} header {head.length === 1 ? "row" : "rows"}, {rows.length} rows)</span>
      </p>
      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-fog/30 p-2">
        <table className="w-full border-separate border-spacing-1">
          {head.length ? (
            <thead>
              {head.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => cellView("head", cell, r, c))}
                  {rowEnd("head", r)}
                </tr>
              ))}
            </thead>
          ) : null}
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => cellView("rows", cell, r, c))}
                {rowEnd("rows", r)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error ? (
        <p className="text-[0.85rem] text-alert">{error}</p>
      ) : (
        <p className="text-[0.82rem] text-moss">
          Header rows are bold on the website.
          {merged ? " Cells with a dashed border are merged across columns or rows; their merge is kept. Columns can't be added or removed in a table with merged cells." : ""}
        </p>
      )}
      {!disabled ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => update((t) => ({ rows: [...t.rows, blankRow(widthOf(t))] }))} className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}>
            <PlusIcon /> Row
          </button>
          <button type="button" onClick={() => update((t) => ({ head: [...t.head, blankRow(widthOf(t))] }))} className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}>
            <PlusIcon /> Header row
          </button>
          {!merged ? (
            <>
              <button
                type="button"
                onClick={() => update((t) => ({ head: t.head.map((r) => [...r, { text: "" }]), rows: t.rows.map((r) => [...r, { text: "" }]) }))}
                className={`${secondaryButton} h-8 gap-1.5 px-3 text-[0.85rem]`}
              >
                <PlusIcon /> Column
              </button>
              {cols > 1 ? (
                <label className="flex items-center gap-2 text-[0.85rem] text-moss">
                  Remove column
                  <select value="" disabled={disabled} onChange={(e) => e.target.value && void removeColumn(Number(e.target.value))} className="h-8 rounded-lg border border-ink/15 bg-white px-2 text-[0.85rem]">
                    <option value="">…</option>
                    {Array.from({ length: cols }, (_, i) => (
                      <option key={i} value={i}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
