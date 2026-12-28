import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { isLiveSlug, redirectFor } from "./live-slugs";

const ORIGIN = "http://localhost:3120";
const KINDS = ["tours", "experiences", "destinations", "attractions", "themes", "experienceThemes", "attractionThemes", "sections", "cabs", "pages", "blog", "packages"];

const answer = (tours: string[], redirects: unknown[] = []) => ({ ...Object.fromEntries(KINDS.map((k) => [k, []])), tours, redirects });

let respond: () => Promise<Response>;
let fetches = 0;

const succeed = (body: unknown) => (respond = async () => Response.json(body));
const fail = () => (respond = async () => Promise.reject(new Error("timeout")));
const tour = (slug: string) => isLiveSlug("tours", slug, ORIGIN);
const redirect = (path: string) => redirectFor(path, ORIGIN);
/** Lets a background refresh finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

mock.method(console, "error", () => {});
mock.method(globalThis, "fetch", () => {
  fetches += 1;
  return respond();
});

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { __kajaawaLiveSlugs: state } = globalThis as unknown as { __kajaawaLiveSlugs: object };
  Object.assign(state, { at: 0, failures: 0, retryAt: 0, slugs: null, redirects: null, loading: null });
  fetches = 0;
});

test("first load: published is live, unknown is not, old address is redirected", async () => {
  succeed(answer(["dawki"], [{ from: "/old/", to: "/new/", status: 301 }]));
  assert.equal(await tour("dawki"), true);
  assert.equal(await tour("nope"), false);
  assert.deepEqual(await redirect("/old/"), { to: "/new/", status: 301 });
  assert.equal(await redirect("/other/"), null);
  assert.equal(fetches, 1);
});

test("requests at the same moment share one load", async () => {
  succeed(answer(["dawki"]));
  await Promise.all([tour("dawki"), tour("nope"), redirect("/old/"), tour("dawki")]);
  assert.equal(fetches, 1);
});

test("a known page never waits: an old list refreshes in the background", async () => {
  succeed(answer(["dawki"]));
  await tour("dawki");
  mock.timers.tick(15_001);
  respond = () => new Promise(() => {}); // never answers
  assert.equal(await tour("dawki"), true);
  assert.equal(fetches, 2);
});

test("a page published a moment ago is found at once", async () => {
  succeed(answer([]));
  assert.equal(await tour("new"), false);
  succeed(answer(["new"]));
  mock.timers.tick(2_001);
  assert.equal(await tour("new"), true);
});

test("nothing loaded yet and a failure: one try, the page decides, nothing is redirected", async () => {
  fail();
  assert.equal(await redirect("/tours/dawki/"), null);
  assert.equal(await tour("dawki"), true);
  assert.equal(await tour("nope"), true);
  assert.equal(fetches, 1);
});

test("a failed refresh never turns an unknown page into a 404, and keeps the old lists", async () => {
  succeed(answer(["dawki"], [{ from: "/old/", to: "/new/", status: 302 }]));
  await tour("dawki");
  fail();
  mock.timers.tick(2_001);
  assert.equal(await tour("just-published"), true);
  assert.equal(await tour("dawki"), true);
  assert.deepEqual(await redirect("/old/"), { to: "/new/", status: 302 });
  assert.equal(fetches, 2);
});

test("pauses 2, 4, 8, then 15 seconds between failures", async () => {
  fail();
  await tour("x");
  let expected = 1;
  for (const pause of [2_000, 4_000, 8_000, 15_000, 15_000]) {
    mock.timers.tick(pause - 1);
    await tour("x");
    await redirect("/x/");
    assert.equal(fetches, expected, `asked again before ${pause} ms`);
    mock.timers.tick(1);
    await tour("x");
    assert.equal(fetches, ++expected, `did not ask again after ${pause} ms`);
  }
});

test("recovery brings real 404s back and starts the pauses over", async () => {
  fail();
  await tour("x");
  mock.timers.tick(2_000);
  await tour("x");
  succeed(answer(["dawki"]));
  mock.timers.tick(4_000);
  assert.equal(await tour("x"), false);
  assert.equal(await tour("dawki"), true);

  fail();
  mock.timers.tick(2_001);
  await tour("x");
  const before = fetches;
  mock.timers.tick(2_000);
  await tour("x");
  assert.equal(fetches, before + 1);
});

test("an incomplete answer or an error status counts as a failure and replaces nothing", async () => {
  succeed(answer(["dawki"], [{ from: "/old/", to: "/new/", status: 301 }]));
  await tour("dawki");
  const bad = [async () => Response.json({ tours: [], redirects: [] }), async () => new Response("down", { status: 503 }), async () => new Response("<html>")];
  for (const next of bad) {
    respond = next;
    mock.timers.tick(15_001);
    assert.equal(await tour("nope"), true);
    assert.equal(await tour("dawki"), true);
    assert.deepEqual(await redirect("/old/"), { to: "/new/", status: 301 });
  }
  assert.equal(fetches, 1 + bad.length);
});

test("removed pages and redirects go away after the next refresh", async () => {
  succeed(answer(["dawki"], [{ from: "/old/", to: "/new/", status: 301 }]));
  await tour("dawki");
  succeed(answer([]));
  mock.timers.tick(15_001);
  await tour("dawki");
  await settle();
  assert.equal(await tour("dawki"), false);
  assert.equal(await redirect("/old/"), null);
});
