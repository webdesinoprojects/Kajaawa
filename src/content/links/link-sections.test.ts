import assert from "node:assert/strict";
import { test } from "node:test";
import { linkSectionsSchema, splitLinkSections } from "./link-sections";

const h = (text: string) => ({ type: "heading", level: 2, text });
const p = (...content: { text: string; href?: string }[]) => ({ type: "p", content });
const a = (text: string, href = `/${text.toLowerCase()}/`) => ({ text, href });
const faq = { type: "faq", items: [] };

test("link paragraphs at the end become sections, in order; the article is untouched", () => {
  const article = [h("Intro"), p({ text: "See " }, a("Tours"), { text: " for more." }), h("Read"), p(a("Guide")), p({ text: "A long sentence follows it here, with a full stop." }), faq];
  const r = splitLinkSections([...article, h("Our Tours"), p(a("One")), p({ text: "Two" }), p(a("Three")), h("Our Cabs"), p(a("Four"), { text: " " }, a("Five"))]);
  assert.deepEqual(r.blocks, article);
  assert.deepEqual(r.sections, [
    { title: "Our Tours", links: [{ label: "One", href: "/one/" }, { label: "Two", href: "" }, { label: "Three", href: "/three/" }] },
    { title: "Our Cabs", links: [{ label: "Four", href: "/four/" }, { label: "Five", href: "/five/" }] },
  ]);
  assert.ok(linkSectionsSchema.safeParse(r.sections).success);
});

test("lists and links blocks move too; own full addresses become paths", () => {
  const r = splitLinkSections([faq, h("Lists"), { type: "list", ordered: false, items: [[a("One", "https://www.kajaawa.com/one/")]] }, { type: "links", title: "Block", items: [{ label: "Two", href: "/two/" }] }]);
  assert.deepEqual(r.blocks, [faq]);
  assert.deepEqual(r.sections, [{ title: "Lists", links: [{ label: "One", href: "/one/" }] }, { title: "Block", links: [{ label: "Two", href: "/two/" }] }]);
});

test("links that are not the last thing, or have no heading, stay in the article", () => {
  const middle = [h("Links"), p(a("One")), faq];
  assert.deepEqual(splitLinkSections(middle), { blocks: middle, sections: [] });
  const bare = [faq, p(a("One"))];
  assert.deepEqual(splitLinkSections(bare), { blocks: bare, sections: [] });
  const bullets = [h("Cabs"), { type: "list", ordered: false, items: [[a("One")], [{ text: "Two" }], [{ text: "Three" }]] }];
  assert.deepEqual(splitLinkSections(bullets), { blocks: bullets, sections: [] });
});
