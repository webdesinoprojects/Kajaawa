import assert from "node:assert/strict";
import { test } from "node:test";
import { endOfSubs, moveRange, moveTarget, rowHint, sectionsOf, type ArticleBlock } from "./article-sections";
import { blocksToDoc, docToBlocks, withoutEmptyText, type TextBlock } from "./article-text";
import { linkAddress } from "./inline-runs";

const p = (text: string): TextBlock => ({ type: "p", content: [{ text }] });
const h = (text: string, level = 2) => ({ type: "heading", level, text });

test("text goes to the writing box and back unchanged", () => {
  const blocks: TextBlock[] = [
    { type: "p", content: [{ text: "Call " }, { text: "now", bold: true }, { text: " or " }, { text: "see  this", bold: true, href: "/tours/" }, { text: "." }] },
    { type: "list", ordered: true, items: [[{ text: "One" }], [{ text: "Two", href: "tel:+911" }]] },
    { type: "list", ordered: false, items: [[{ text: "Three" }]] },
    p("End"),
  ];
  assert.deepEqual(docToBlocks(blocksToDoc(blocks)), blocks);
});

test("empty lines go; an empty box keeps its place until saved", () => {
  assert.deepEqual(docToBlocks({ type: "doc", content: [{ type: "paragraph" }, ...blocksToDoc([p("A")]).content!, { type: "paragraph" }] }), [p("A")]);
  assert.deepEqual(docToBlocks(blocksToDoc([])), [{ type: "p", content: [] }]);
  assert.deepEqual(withoutEmptyText([h("A"), { type: "p", content: [] }, p("B"), { type: "list", ordered: false, items: [[]] }]), [h("A"), p("B")]);
});

test("sections: intro, headings, sub-headings, text runs and other blocks", () => {
  const s = sectionsOf([p("intro"), h("A"), p("1"), p("2"), { type: "image" }, p("3"), h("A1", 3), h("B")] as ArticleBlock[]);
  assert.deepEqual(s.map((x) => [x.heading, x.start, x.end, x.level, x.depth]), [[-1, 0, 1, 0, 0], [1, 1, 6, 2, 0], [6, 6, 7, 3, 1], [7, 7, 8, 2, 0]]);
  assert.deepEqual(s[1]!.parts, [{ text: true, start: 2, end: 4 }, { text: false, start: 4, end: 5 }, { text: true, start: 5, end: 6 }]);
});

test("the hint on a row without a heading: photo, its text, the opening words", () => {
  const hint = (...blocks: object[]) => rowHint(blocks as ArticleBlock[], sectionsOf(blocks as ArticleBlock[])[0]!);
  const image = { type: "image", src: "/a.jpg", alt: "" };
  assert.deepEqual(hint(p(" "), p("Book  a taxi"), image, p("Scenic Road")), { photo: "/a.jpg", photoText: "Scenic Road", opening: "Book a taxi" });
  assert.deepEqual(hint(p("Book"), { ...image, caption: "The road" }, p("More")), { photo: "/a.jpg", photoText: "The road", opening: "Book" });
  // The text after a photo that comes first is the opening: not said twice.
  assert.deepEqual(hint(image, p("Book")), { photo: "/a.jpg", opening: "Book" });
  assert.deepEqual(hint({ type: "list", ordered: false, items: [[{ text: "One" }], [{ text: "Two" }]] }), { opening: "One Two" });
  assert.deepEqual(hint({ ...image, src: "" }), {});
});

test("a section moves with its sub-sections", () => {
  const blocks = [p("intro"), h("A"), h("A1", 3), h("A2", 3), h("B"), h("B1", 3)] as ArticleBlock[];
  const s = sectionsOf(blocks);
  const move = (at: number, d: "up" | "down") => {
    const to = moveTarget(s, at, d);
    return to === null ? null : moveRange(s, at, endOfSubs(s, at), to).map((x) => (x.heading < 0 ? "intro" : (blocks[x.heading]!.text as string)));
  };
  assert.deepEqual(move(1, "down"), ["intro", "B", "B1", "A", "A1", "A2"]);
  assert.deepEqual(move(4, "up"), ["intro", "B", "B1", "A", "A1", "A2"]);
  assert.equal(move(1, "up"), null);
  assert.equal(move(4, "down"), null);
  assert.deepEqual(move(3, "up"), ["intro", "A", "A2", "A1", "B", "B1"]);
  assert.deepEqual(move(3, "down"), ["intro", "A", "A1", "B", "A2", "B1"]);
  assert.deepEqual(move(2, "up"), ["intro", "A1", "A", "A2", "B", "B1"]);
});

test("an added section stands on its own: it never takes sub-headings with it", () => {
  const blocks = [p("intro"), h("A"), p("1"), { type: "added" }, h("A1", 3), h("B")] as ArticleBlock[];
  const s = sectionsOf(blocks);
  assert.deepEqual(s.map((x) => [x.start, x.end, x.level, x.depth, Boolean(x.added)]), [[0, 1, 0, 0, false], [1, 3, 2, 0, false], [3, 4, 2, 0, true], [4, 5, 3, 0, false], [5, 6, 2, 0, false]]);
  assert.equal(endOfSubs(s, 2), 3);
  assert.equal(moveTarget(s, 2, "up"), 1);
  const loose = sectionsOf([{ type: "added" }, p("x")] as ArticleBlock[]);
  assert.deepEqual(loose.map((x) => [x.start, x.end]), [[0, 1], [1, 2]]);
});

test("typed addresses", () => {
  assert.deepEqual(["/tours/", "www.x.com", "a@b.com", "+91 60331 14867", "tel:1"].map(linkAddress), ["/tours/", "https://www.x.com", "mailto:a@b.com", "tel:+916033114867", "tel:1"]);
});
