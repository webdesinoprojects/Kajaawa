/**
 * Lists the tours on the live website that change when the "Book online" tick goes (1 Jan 2027)
 * and the filled dates alone decide. Run it BEFORE that deploy; it only reads public pages:
 *
 *   node scripts/list-tours-tick-change.mjs
 *
 * - "Will start taking payments": dates are filled in, but the tick is off today.
 * - "Will become Send query": the tick is on today, but no date still to come is filled in.
 */
const SITE = (process.argv[2] ?? "https://www.kajaawa.com").replace(/\/$/, "");
const get = async (path) => {
  for (let tries = 0; ; tries++) {
    try {
      const res = await fetch(SITE + path, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.text();
      if (res.status === 404 || tries >= 2) throw new Error(`${res.status}`);
    } catch (e) {
      if (tries >= 2 || e.message === "404") throw new Error(`${path}: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 1000 * (tries + 1)));
  }
};

const maps = await Promise.all(["/sitemap.xml", "/urlmiftah.xml"].map((p) => get(p).catch(() => "")));
const nested = [...maps.join("").matchAll(/<sitemap>\s*<loc>([^<]+)/g)].map((m) => new URL(m[1]).pathname);
maps.push(...(await Promise.all(nested.map((p) => get(p).catch(() => "")))));
const list = await get("/tours/").catch(() => "");
const slugs = [...new Set([...`${maps.join("")} ${list}`.matchAll(/\/tours\/([a-z0-9-]+)\//g)].map((m) => m[1]))].filter((s) => s !== "page");

const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10); // India
const starts = [];
const stops = [];
const same = [];
const failed = [];
async function check(slug) {
  try {
    const html = await get(`/tours/${slug}/`);
    const online = html.includes("data-book-online");
    // The page's own data names its packages: {"id":"tier-0","name":"Package",…}.
    const ids = [...new Set([...html.matchAll(/\\"id\\":\\"([a-z0-9-]+)\\",\\"name\\":/g)].map((m) => m[1]))];
    if (!ids.length) throw new Error("no packages found on the page");
    let filled = false;
    for (const id of ids) {
      const days = JSON.parse(await get(`/api/tours/${slug}/stock/?package=${id}`)).data?.days ?? {};
      if (Object.keys(days).some((d) => d > today)) filled = true;
    }
    if (filled && !online) starts.push(slug);
    else if (!filled && online) stops.push(slug);
    else same.push({ slug, online });
  } catch (e) {
    failed.push(`${slug} (${e.message})`);
  }
}
const queue = [...slugs];
await Promise.all(Array.from({ length: 4 }, async () => { for (let s; (s = queue.shift()); ) await check(s); }));

const show = (title, rows) => console.log(`\n${title}: ${rows.length}${rows.map((r) => `\n  ${r}`).join("")}`);
console.log(`${slugs.length} tours on ${SITE}`);
show("Will start taking payments (empty their dates first if they shouldn't)", starts.sort());
show("Will become Send query (fill their dates to keep Book now)", stops.sort());
show("Stay Book now", same.filter((s) => s.online).map((s) => s.slug).sort());
console.log(`\nStay Send query: ${same.filter((s) => !s.online).length}`);
show("Couldn't be checked", failed.sort());
