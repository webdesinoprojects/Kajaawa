import assert from "node:assert/strict";
import { test } from "node:test";
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { newPriceOption } from "@/features/experiences/components/editor/blanks";
import { blankTour } from "./components/editor/one-tour-blanks";
import { tourGoodToAdd } from "./tour-missing";
import { checkTour, checkTourDraft } from "./tours-admin.schema";

const titled = (): UnifiedTour => ({ ...blankTour("tour"), slug: "my-tour", title: "My tour" });
/** As the browser sends it: an empty number box is NaN, which travels as null. */
const sent = <T>(data: T): T => JSON.parse(JSON.stringify(data)) as T;

function complete(): UnifiedTour {
  const t = titled();
  t.seo.title = "My tour in Meghalaya with a guide";
  t.gallery = ["a", "b", "c"].map((n) => ({ src: `/${n}.jpg`, alt: n }));
  const p = t.packages[0]!;
  p.name = "Standard";
  p.priceOptions[0] = { ...p.priceOptions[0]!, label: "1 person", price: 1000 };
  p.itinerary[0]!.title = "Day 1";
  p.itinerary[0]!.stops[0]!.title = "Pickup";
  return t;
}

test("a draft with only a title saves, its empty boxes stay empty, and it can't be published", () => {
  const draft = checkTourDraft(sent(titled()));
  assert.ok(draft.ok);
  assert.deepEqual([draft.tour.seo.title, draft.tour.gallery[0]!.src, draft.tour.packages[0]!.name, draft.tour.packages[0]!.itinerary[0]!.stops[0]!.title], ["", "", "", ""]);
  assert.ok(!JSON.stringify(draft.tour).includes("…"));
  assert.ok(!checkTour(draft.tour).ok);
  // Opened and saved again, it is the same.
  const again = checkTourDraft(sent(draft.tour));
  assert.ok(again.ok);
  assert.deepEqual(sent(again.tour), sent(draft.tour));
});

test("a draft still needs its title and address", () => {
  for (const key of ["title", "slug"]) {
    const r = checkTourDraft({ ...titled(), [key]: "" });
    // Only that one is pointed out, not every empty box.
    assert.ok(!r.ok);
    assert.deepEqual(Object.keys(r.fields), [key]);
  }
});

test("what is filled in wrongly still stops a draft", () => {
  const t = titled();
  t.packages[0]!.priceOptions[0]!.price = -5;
  const r = checkTourDraft(t);
  assert.ok(!r.ok);
  assert.ok("packages.0.priceOptions.0.price" in r.fields);
  assert.ok(!checkTourDraft({ ...titled(), related: ["my-tour"] }).ok);
});

test("unfinished price rows, empty numbers and empty lists are kept as typed", () => {
  const t = titled();
  t.packages[0]!.priceOptions.push(newPriceOption(), { ...newPriceOption(), guests: { min: 4, max: Number.NaN }, label: "4 people" });
  t.payment = { mode: "advance", percent: Number.NaN };
  t.importantInfo = [{ title: "", items: [] }];
  t.tagGroups = [{ title: "", links: [{ label: "", href: "" }] }];
  const r = checkTourDraft(sent(t));
  assert.ok(r.ok);
  const rows = r.tour.packages[0]!.priceOptions;
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[2]!.label, rows[2]!.guests.min, rows[2]!.guests.max], ["4 people", 4, null]);
  assert.deepEqual(r.tour.importantInfo, [{ title: "", items: [] }]);
  assert.equal(r.tour.payment.percent ?? null, null);
  assert.equal(r.tour.tagGroups[0]!.links[0]!.href, "");
  assert.ok(!JSON.stringify(r.tour).includes("…"));
});

test("a per-cab package without its seats saves as a draft", () => {
  const t = complete();
  t.packages[0]!.pricingMode = "per-cab";
  const r = checkTourDraft(sent(t));
  assert.ok(r.ok && r.tour.packages[0]!.cab?.seats === undefined);
  assert.ok(!checkTour(sent(t)).ok);
});

test("a complete tour reads the same either way", () => {
  const tour = complete();
  const [draft, full] = [checkTourDraft(tour), checkTour(tour)];
  assert.ok(draft.ok && full.ok);
  assert.deepEqual(draft.tour, full.tour);
});

test("good to add: what is empty is listed, what is filled in is not", () => {
  const t = complete();
  const labels = (reviews: number | null) => tourGoodToAdd(t, reviews).map((m) => m.label);
  assert.deepEqual(labels(0), ["Duration text", "Category tags", "Intro summary", "Highlights", "What's included", "FAQs", "Destination", "Google description"]);
  t.gallery = [{ src: "/a.jpg", alt: "" }];
  t.packages[0]!.priceOptions[0]!.price = 0;
  t.seo.description = "Too short";
  t.categories = ["Camping"];
  assert.ok(!labels(0).includes("Category tags"));
  for (const l of ["More photos", "Price or review", "Longer Google description"]) assert.ok(labels(0).includes(l), l);
  assert.ok(labels(2).includes("Price"));
});
