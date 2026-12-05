"use client";

/**
 * The block kinds a tour's free-text sections and policies use (`ContentBlock` in
 * src/content/tours/schema.ts), for the shared block editor.
 */
import { BlockList, InlineLines, InlineText, runsText, shorten, TableGrid, type BlockKind } from "@/features/admin-shell/components/block-editor";
import { Row, Text, type Path } from "@/features/admin-shell/components/form-kit";
import type { ContentBlock } from "@/content/tours/schema";

type Of<T extends ContentBlock["type"]> = Extract<ContentBlock, { type: T }>;

export const TOUR_BLOCK_KINDS: readonly BlockKind[] = [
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
    make: (): Of<"list"> => ({ type: "list", items: [] }),
    summary: (b: Of<"list">) => shorten(`${b.items.length} items: ${b.items.map(runsText).join(" · ")}`),
    fields: (path) => <InlineLines path={[...path, "items"]} label="Items" />,
  },
  {
    type: "heading",
    label: "Heading",
    make: (): Of<"heading"> => ({ type: "heading", text: "" }),
    summary: (b: Of<"heading">) => shorten(b.text),
    fields: (path) => <Text path={[...path, "text"]} label="Heading" wide />,
  },
  {
    type: "label",
    label: "Small label",
    make: (): Of<"label"> => ({ type: "label", text: "" }),
    summary: (b: Of<"label">) => shorten(b.text),
    fields: (path) => <Text path={[...path, "text"]} label="Label" hint="A short line in small letters, e.g. above a list." wide />,
  },
  {
    type: "fact",
    label: "Fact",
    make: (): Of<"fact"> => ({ type: "fact", label: "", value: "" }),
    summary: (b: Of<"fact">) => shorten(`${b.label}: ${b.value}`),
    fields: (path) => (
      <Row>
        <Text path={[...path, "label"]} label="Name" placeholder="Places Covered" />
        <Text path={[...path, "value"]} label="Value" placeholder="Shillong, Cherrapunji" />
      </Row>
    ),
  },
  {
    type: "table",
    label: "Table",
    make: (): Of<"table"> => ({ type: "table", head: ["", ""], rows: [["", ""]] }),
    summary: (b: Of<"table">) => shorten(`${b.caption ? `${b.caption}: ` : ""}${b.head.join(" | ")} (${b.rows.length} rows)`),
    fields: (path) => (
      <>
        <Text path={[...path, "caption"]} label="Caption" optional hint="Optional. Shown above the table." wide />
        <TableGrid path={path} />
      </>
    ),
  },
] satisfies readonly BlockKind[];

/** A tour section's (or policy's) blocks. */
export function TourBlocks({ path, label = "Content", hint }: { path: Path; label?: string; hint?: string }) {
  return <BlockList path={path} label={label} hint={hint} kinds={TOUR_BLOCK_KINDS} />;
}
