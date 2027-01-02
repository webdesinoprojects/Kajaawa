/** Half-filled drafts and "Good to add" of every form but the tours' (features/tours/tour-drafts.test.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Attraction } from "@/content/attractions/schema";
import type { BlogPost } from "@/content/blog/schema";
import type { CabPage } from "@/content/cabs/schema";
import type { Page } from "@/content/pages/schema";
import { attractionGoodToAdd } from "@/features/attractions/attraction-missing";
import { checkAttraction, checkAttractionDraft } from "@/features/attractions/attractions-admin.schema";
import { checkPost, checkPostDraft } from "@/features/blog/blog-admin.schema";
import { postGoodToAdd } from "@/features/blog/post-missing";
import { checkTaxiPackage, checkTaxiPackageDraft, type TaxiPackageInput } from "@/features/cab-booking/cab-fares-admin.schema";
import { packageGoodToAdd } from "@/features/cab-booking/package-missing";
import { cabPageGoodToAdd } from "@/features/cabs/cab-page-missing";
import { checkCabPage, checkCabPageDraft } from "@/features/cabs/cab-pages-admin.schema";
import { blankDestination } from "@/features/destinations/components/editor/blanks";
import { destinationGoodToAdd } from "@/features/destinations/destination-missing";
import { checkDestination, checkDestinationDraft } from "@/features/destinations/destinations-admin.schema";
import { pageGoodToAdd } from "@/features/pages/page-missing";
import { checkPage, checkPageDraft } from "@/features/pages/pages-admin.schema";
import { googleItems, photosWithoutText } from "./good-to-add";

const attraction = (): Attraction => ({ slug: "a-place", name: "A place", pages: ["attractions"], destination: "", destinations: [], visitOrder: [], place: "", text: "", image: { src: "", alt: "" }, images: [], stops: [], themes: [], labels: [], added: [], seo: {} });
const post = (): BlogPost => ({ slug: "a-post", title: "A post", summary: "", cover: null, author: "", publishedOn: "2027-01-02", seo: { title: "", description: "" }, body: { type: "doc", content: [{ type: "paragraph" }] }, tours: [], destinations: [], showOn: ["overview"], plan: [], added: [] });
const taxi = (): TaxiPackageInput => ({ title: "A package", excerpt: "", seo: {}, about: [], days: 1, nights: 0, start: "", end: "", places: [], destinations: [], cover: "", gallery: [], itinerary: [], inclusions: [], exclusions: [], notes: [], onlineBooking: true, prices: [], cabOrder: [], added: [] });
const cab = (): CabPage => ({ slug: "a-cab", title: "A cab", seo: { title: "", description: "", ogImage: null }, heroImage: null, blocks: [], added: [], linkSections: [], destinations: [], cabTypes: [], locations: [] });
const page = (category: Page["category"] = "package_list"): Page => ({ path: "/a-page/", title: "A page", layout: category === "taxi" ? "taxi" : "standard", category, seo: { title: "", description: "" }, hero: null, blocks: [], added: [], linkSections: [] });
const destination = () => ({ ...blankDestination(), slug: "a-place", name: "A place" });

type Checked = { ok: true } | { ok: false; fields: Record<string, string> };
const clean = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;
function assertKept(back: unknown, sent: unknown, path: string): void {
  if (!sent || typeof sent !== "object") return assert.equal(back, sent, path);
  if (Array.isArray(sent)) assert.equal((back as unknown[]).length, sent.length, path);
  for (const [key, was] of Object.entries(sent)) assertKept((back as Record<string, unknown>)[key], was, `${path}.${key}`);
}
/** The draft saves and comes back as it was sent; publishing asks for exactly `needed`. */
function halfFilled(data: object, draft: (raw: unknown) => Checked, full: (raw: unknown) => Checked, needed: string[]) {
  const sent = clean(data);
  const saved = draft(sent);
  assert.ok(saved.ok, JSON.stringify(saved));
  const [value] = Object.entries(saved).flatMap(([k, v]) => (k === "ok" ? [] : [v as unknown as object]));
  const back = clean(value) as Record<string, unknown>;
  // The schema may add its usual empty lists; nothing sent is changed.
  assertKept(back, sent, "");
  const strict = full(sent);
  assert.deepEqual(strict.ok ? [] : Object.keys(strict.fields).sort(), [...needed].sort());
}

test("each form's draft saves with only its name and address", () => {
  halfFilled(attraction(), checkAttractionDraft, checkAttraction, ["destinations", "image.src", "text"]);
  halfFilled(post(), checkPostDraft, checkPost, ["author", "summary"]);
  halfFilled(taxi(), checkTaxiPackageDraft, checkTaxiPackage, ["cover", "end", "start"]);
  halfFilled(cab(), checkCabPageDraft, checkCabPage, ["seo.title"]);
  halfFilled(page(), checkPageDraft, checkPage, ["seo.description", "seo.title"]);
  halfFilled(page("taxi"), checkPageDraft, checkPage, ["seo.description", "seo.title"]);
  halfFilled(destination(), checkDestinationDraft, checkDestination, ["hero.images.0.src", "hero.images.1.src", "hero.images.2.src", "hero.intro", "hero.tagline", "seo.description", "seo.title"]);
});

test("a guide without its photo, and a destination with one photo, save as drafts", () => {
  const guide = { ...page("tourism"), seo: { title: "A guide", description: "About it" } };
  halfFilled(guide, checkPageDraft, checkPage, ["hero"]);
  const one = destination();
  one.hero.images = [{ src: "/wp-content/uploads/a.jpg", alt: "" }];
  const r = checkDestinationDraft(clean(one));
  assert.ok(r.ok && r.destination.hero.images.length === 1);
});

test("items just added and still empty are kept", () => {
  const p = page();
  p.blocks = [
    { type: "heading", level: 2, text: "" },
    { type: "image", src: "", alt: "" },
    { type: "faq", items: [{ question: "", answer: [] }] },
    { type: "button", label: "", href: "" },
    { type: "cards", items: [{ title: "", href: "", image: null }, { title: "", href: "", image: null }] },
  ];
  p.linkSections = [{ title: "", links: [{ label: "", href: "" }] }];
  const saved = checkPageDraft(clean(p));
  assert.ok(saved.ok, JSON.stringify(saved));
  assert.deepEqual(clean(saved.value.blocks), clean(p.blocks));
  assert.deepEqual(saved.value.linkSections, p.linkSections);

  const d = destination();
  d.faqs = [{ question: "", answer: "" }];
  d.nearby = [{ name: "", text: "", href: "" }];
  d.tagGroups = [{ title: "", links: [{ label: "", href: "" }] }];
  const dest = checkDestinationDraft(clean(d));
  assert.ok(dest.ok && dest.destination.nearby[0]!.href === "" && dest.destination.faqs[0]!.question === "");

  const t = { ...taxi(), days: null, itinerary: [{ title: "", text: "" }], gallery: [""], prices: [{ vehicle: "sedan", price: null }] };
  const pkg = checkTaxiPackageDraft(t);
  assert.ok(pkg.ok && pkg.package.days === null && pkg.package.prices[0]!.price === null);
});

test("the name and address stay required, and wrong values are still refused", () => {
  const fields = (r: Checked) => (r.ok ? [] : Object.keys(r.fields));
  assert.deepEqual(fields(checkAttractionDraft({ ...attraction(), name: "" })), ["name"]);
  assert.deepEqual(fields(checkPostDraft({ ...post(), title: "", slug: "Not An Address" })).sort(), ["slug", "title"]);
  assert.deepEqual(fields(checkTaxiPackageDraft({ ...taxi(), title: "", days: 500 })).sort(), ["days", "title"]);
  assert.deepEqual(fields(checkCabPageDraft({ ...cab(), slug: "" })), ["slug"]);
  assert.deepEqual(fields(checkPageDraft({ ...page(), path: "/tours/mine/" })), ["path"]);
  assert.deepEqual(fields(checkDestinationDraft({ ...destination(), name: "", tourOrder: ["Bad One"] })).sort(), ["name", "tourOrder.0"]);
  // A link that isn't one, even on a draft.
  assert.ok(!checkPageDraft({ ...page(), blocks: [{ type: "button", label: "Go", href: "javascript:alert(1)" }] }).ok);
});

test("good to add: each form lists its own, and what fills itself in isn't listed", () => {
  const labels = (items: { label: string }[]) => items.map((i) => i.label);
  assert.deepEqual(labels(attractionGoodToAdd(attraction())), ["Place", "About text", "Timings", "Entry fee", "Best time", "Theme"]);
  assert.deepEqual(labels(postGoodToAdd(post())), ["Cover photo", "Article text", "Category", "Destination"]);
  assert.deepEqual(labels(packageGoodToAdd(taxi())), ["Price", "About text", "Places covered", "Itinerary", "Included", "Not included", "Destination", "Google description"]);
  assert.deepEqual(labels(cabPageGoodToAdd(cab(), { hasPrice: false, hasLocations: true })), ["Hero photo", "Trip type", "Article", "Starting price on cards", "Destination", "Cab location", "Google description"]);
  assert.ok(!labels(cabPageGoodToAdd(cab(), { hasPrice: true, hasLocations: false })).some((l) => l === "Starting price on cards" || l === "Cab location"));
  assert.deepEqual(labels(pageGoodToAdd(page())), ["Hero photo", "Content"]);
  assert.deepEqual(labels(pageGoodToAdd(page("legal"))), ["Last updated date"]);
  assert.deepEqual(labels(destinationGoodToAdd(destination())), ["Quick facts", "Must-visit line", "Good to know", "Travel information", "FAQs", "Related destinations", "Why choose us"]);
});

test("Google lengths", () => {
  const labels = (title: string, description: string) => googleItems({ title, description }).map((i) => i.label);
  assert.deepEqual(labels("Short", "Short too"), ["Longer Google title", "Longer Google description"]);
  assert.deepEqual(labels("x".repeat(61), "x".repeat(161)), ["Shorter Google title", "Shorter Google description"]);
  assert.deepEqual(labels("x".repeat(40), "x".repeat(120)), []);
});

test("photos without a description of their own are found with their field", () => {
  const src = "/wp-content/uploads/a.jpg";
  const data = { heroImage: src, gallery: [{ src, alt: "Described" }, { src, alt: " " }], video: { src: "/images/a.mp4", poster: src }, seo: { image: { src, alt: "" } }, attractions: [{ image: { src, alt: "" } }], title: "Not a photo" };
  assert.deepEqual(photosWithoutText(data, ["attractions"]).map((p) => p.path), ["heroImage", "gallery.1"]);
});
