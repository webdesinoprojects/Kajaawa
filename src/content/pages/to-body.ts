/**
 * Company and legal pages are written in the Word-style editor (MOVE_PLAN.md 10.10,
 * 10.35). This turns their old blocks into that editor's content. Used by the import
 * script. Only what those 4 pages use is handled: text, headings, lists and photos.
 *
 * No server-only imports: the import script uses it.
 */
import type { PageBlock, PageInlineRun } from "./schema";
import type { BlogDoc, BlogInline, BlogNode } from "../blog/schema";

const inline = (runs: PageInlineRun[]): BlogInline[] =>
  runs
    .filter((r) => r.text !== "")
    .map((r) => {
      const marks = [...(r.bold ? [{ type: "bold" as const }] : []), ...(r.href ? [{ type: "link" as const, attrs: { href: r.href } }] : [])];
      return { type: "text" as const, text: r.text, ...(marks.length && { marks }) };
    });

const paragraph = (runs: PageInlineRun[]): BlogNode => ({ type: "paragraph", content: inline(runs) });

export function blocksToDoc(blocks: PageBlock[]): BlogDoc {
  return {
    type: "doc",
    content: blocks.map((block): BlogNode => {
      switch (block.type) {
        case "p":
          return paragraph(block.content);
        case "heading":
          return { type: "heading", attrs: { level: block.level as 2 | 3 | 4 }, content: inline([{ text: block.text }]) };
        case "list":
          return { type: block.ordered ? "orderedList" : "bulletList", content: block.items.map((item) => ({ type: "listItem", content: [paragraph(item)] })) };
        case "image":
          return { type: "image", attrs: { src: block.src, alt: block.alt, caption: block.caption ?? "" } };
        default:
          throw new Error(`A "${block.type}" block can't be written in the Word-style editor.`);
      }
    }),
  };
}
