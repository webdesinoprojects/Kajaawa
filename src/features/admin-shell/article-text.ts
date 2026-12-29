/**
 * An article's text blocks (paragraphs and lists) as the document the writing box edits, and
 * back. Only what the website can draw: bold, links, bullet and numbered lists. Pure; safe for
 * the browser and the server.
 */
import { normalizeRuns, type Run } from "./inline-runs";

export type TextBlock = { type: "p"; content: Run[] } | { type: "list"; ordered: boolean; items: Run[][] };

type Mark = { type: string; attrs?: Record<string, unknown> };
/** A node of the writing box's document (Tiptap's JSON). */
export type DocNode = { type?: string; text?: string; marks?: Mark[]; content?: DocNode[] };

export const isTextBlock = (b: { type?: unknown }): boolean => b.type === "p" || b.type === "list";

const paragraph = (runs: readonly Run[]): DocNode => {
  // An empty text node isn't allowed; an empty paragraph has no content.
  const content = runs
    .filter((r) => r.text)
    .map((r): DocNode => {
      const marks: Mark[] = [...(r.href !== undefined ? [{ type: "link", attrs: { href: r.href } }] : []), ...(r.bold ? [{ type: "bold" }] : [])];
      return { type: "text", text: r.text, ...(marks.length && { marks }) };
    });
  return { type: "paragraph", ...(content.length && { content }) };
};

export function blocksToDoc(blocks: readonly TextBlock[]): DocNode {
  const content = blocks.map((b): DocNode =>
    b.type === "p" ? paragraph(b.content) : { type: b.ordered ? "orderedList" : "bulletList", content: (b.items.length ? b.items : [[]]).map((item) => ({ type: "listItem", content: [paragraph(item)] })) },
  );
  return { type: "doc", content: content.length ? content : [paragraph([])] };
}

const runsOf = (node: DocNode | undefined): Run[] =>
  normalizeRuns(
    (node?.content ?? []).flatMap((n): Run[] => {
      if (n.type !== "text" || !n.text) return [];
      const href = n.marks?.find((m) => m.type === "link")?.attrs?.href;
      return [{ text: n.text, ...(n.marks?.some((m) => m.type === "bold") && { bold: true }), ...(typeof href === "string" && { href }) }];
    }),
  );

const hasText = (runs: readonly Run[]) => runs.some((r) => r.text.trim());

/** Empty lines and empty list items are dropped; a box with nothing in it is one empty paragraph, so it keeps its place. */
export function docToBlocks(doc: DocNode): TextBlock[] {
  const blocks = (doc.content ?? []).flatMap((n): TextBlock[] => {
    if (n.type === "bulletList" || n.type === "orderedList") {
      const items = (n.content ?? []).map((item) => runsOf(item.content?.[0])).filter(hasText);
      return items.length ? [{ type: "list", ordered: n.type === "orderedList", items }] : [];
    }
    const content = runsOf(n);
    return hasText(content) ? [{ type: "p", content }] : [];
  });
  return blocks.length ? blocks : [{ type: "p", content: [] }];
}

/** The blocks as saved: text boxes left empty are not kept. */
export const withoutEmptyText = <B extends { type: string }>(blocks: readonly B[]): B[] =>
  blocks.filter((b) => {
    const text = b as unknown as TextBlock;
    return text.type === "p" ? hasText(text.content) : text.type === "list" ? text.items.some(hasText) : true;
  });
