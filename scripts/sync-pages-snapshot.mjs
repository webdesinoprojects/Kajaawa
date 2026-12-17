#!/usr/bin/env node
/**
 * Snapshots every remaining WordPress page (page sitemap + /places/) into
 * `src/content/pages/<key>.json`, so the new site can serve each one at its
 * exact URL with its exact wording.
 *
 * Same rules as the cab snapshot: text is copied verbatim, in reading order, as
 * typed blocks (never raw HTML). Links are whitelisted (site paths, google.com/maps,
 * own tel/mailto/wa.me). Scripts, styles, iframes, forms and UI controls (read-more
 * toggles, slider arrows) are dropped, and every dropped link/embed is reported.
 * Images are downloaded into public/media/pages (lazy-load placeholders skipped).
 *
 * Cards (tour packages, travel guides, cab cards) are detected generically: a
 * group of 2+ sibling elements that each hold a photo and point to one link.
 *
 * Usage:
 *   node scripts/sync-pages-snapshot.mjs                 # fetch live pages
 *   node scripts/sync-pages-snapshot.mjs --from <dir>    # parse cached <key>.html files
 *   node scripts/sync-pages-snapshot.mjs --only <key>    # one page
 */
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";

const SITE = "https://www.kajaawa.com";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "src/content/pages");
const MEDIA_DIR = path.join(ROOT, "public/media/pages");
const MEDIA_LOOKUP = [
  ["/media/home", path.join(ROOT, "public/media/home")],
  ["/media/tours", path.join(ROOT, "public/media/tours")],
  ["/media/cabs", path.join(ROOT, "public/media/cabs")],
  ["/media/pages", MEDIA_DIR],
];
const FETCH_TIMEOUT_MS = 30_000;
const USER_AGENT = "Mozilla/5.0 (compatible; site-snapshot/1.0)";
const OWN_PHONE = "916033114867";
const OWN_EMAIL = "info@kajaawa.com";

const args = process.argv.slice(2);
const argOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const fromDir = argOf("--from");
const only = argOf("--only");

const report = { droppedLinks: [], droppedEmbeds: [], warnings: [] };
const clean = (s) => s.replace(/\s+/g, " ").trim();
const exists = (f) => access(f).then(() => true, () => false);
const keyOf = (urlPath) => urlPath.replace(/^\/|\/$/g, "").replace(/\//g, "__") || "_root";

/* ------------------------------------------------------------------ */
/* Links + media                                                       */
/* ------------------------------------------------------------------ */

function sanitizeHref(raw, where) {
  const href = (raw ?? "").trim();
  if (!href || href.startsWith("#") || href.startsWith("javascript:")) return null;
  let url;
  try {
    url = new URL(href, SITE);
  } catch {
    report.droppedLinks.push({ where, href, reason: "unparseable" });
    return null;
  }
  if (url.protocol === "tel:" && url.href.replace(/\D/g, "").endsWith(OWN_PHONE.slice(2))) return `tel:+${OWN_PHONE}`;
  if (url.protocol === "mailto:" && url.pathname.toLowerCase() === OWN_EMAIL) return `mailto:${OWN_EMAIL}`;
  if (url.protocol === "https:" || url.protocol === "http:") {
    const host = url.hostname.toLowerCase();
    if (host === "www.kajaawa.com" || host === "kajaawa.com") {
      // Typos in the old content: "/www.kajaawa.com/x/", "/https:/www.kajaawa.com/x/" → "/x/". "/blank" was a dead link.
      const p = url.pathname.replace(/\/{2,}/g, "/").replace(/^\/(?:https?:\/)?(?:www\.)?kajaawa\.com(?=\/)/, "");
      if (p === "/blank" || p === "/blank/") {
        report.droppedLinks.push({ where, href, reason: "dead link on the old site" });
        return null;
      }
      return p;
    }
    if ((host === "www.google.com" || host === "google.com") && url.pathname.startsWith("/maps")) return url.href;
    if ((host === "wa.me" || host === "api.whatsapp.com") && url.href.replace(/\D/g, "").includes(OWN_PHONE)) return `https://wa.me/${OWN_PHONE}`;
  }
  report.droppedLinks.push({ where, href: href.slice(0, 160), reason: "not whitelisted" });
  return null;
}

const originalOf = (u) => u.replace(/-\d+x\d+(\.[a-z]+)$/i, "$1");
const mediaCache = new Map();

function localize(src) {
  if (!src) return Promise.resolve(null);
  if (!mediaCache.has(src)) {
    mediaCache.set(
      src,
      (async () => {
        let url;
        try {
          url = new URL(src, SITE);
        } catch {
          return null;
        }
        if (url.pathname.includes("placeholder-image")) return null;
        if (!/(^|\.)kajaawa\.com$/.test(url.hostname) || !url.pathname.startsWith("/wp-content/uploads/")) {
          report.warnings.push(`image from unexpected host skipped: ${src.slice(0, 120)}`);
          return null;
        }
        for (const candidate of [...new Set([originalOf(url.href), url.href])]) {
          const name = path.basename(new URL(candidate).pathname);
          for (const [prefix, dir] of MEDIA_LOOKUP) if (await exists(path.join(dir, name))) return `${prefix}/${name}`;
          if (fromDir && process.env.NO_DOWNLOAD) continue;
          const res = await fetch(candidate.replace("://kajaawa.com", "://www.kajaawa.com"), { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }).catch(() => null);
          if (!res?.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) continue;
          await mkdir(MEDIA_DIR, { recursive: true });
          await writeFile(path.join(MEDIA_DIR, name), Buffer.from(await res.arrayBuffer()));
          return `/media/pages/${name}`;
        }
        report.warnings.push(`image unavailable on the live site: ${src}`);
        return null;
      })(),
    );
  }
  return mediaCache.get(src);
}

const imgSrc = (img) => img?.getAttribute("data-src") || img?.getAttribute("data-lazy-src") || img?.getAttribute("src") || null;

/* ------------------------------------------------------------------ */
/* Inline + block extraction                                           */
/* ------------------------------------------------------------------ */

const SKIP = new Set(["SCRIPT", "STYLE", "META", "TITLE", "LINK", "NOSCRIPT", "SVG", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "FORM", "TEMPLATE"]);
const isIcon = (el) => el.tagName === "I" && (/(^|\s)fa(\s|$)|(^|\s)fa-/.test(el.getAttribute("class") || "") || !el.textContent.trim());
const EMBEDS = new Set(["IFRAME", "VIDEO", "OBJECT", "EMBED"]);
const BLOCK_SELECTOR = "p,ul,ol,table,h1,h2,h3,h4,h5,h6,figure,img,div,section,iframe,blockquote";
/** Interface chrome from the old theme — not content. */
const UI_CHROME = [
  ".readmore-btn-wrapper", "#readMoreToggle", ".read-more-container-block", ".tj-slider-dots", ".tj-slider-btn",
  ".contact-container", ".wp-block-spacer", ".glider-prev", ".glider-next", ".glider-dots", ".carousel-arrow-4slide",
  ".wpcf7", ".query-form", ".enquiry-form", "#respond", ".comments-area", ".sharedaddy", ".post-navigation",
].join(",");

/** A line break (`<br>`) inside a paragraph, kept only by paragraphsOf. */
const BREAK = Symbol("br");

function inlineOf(node, where, keepBreaks = false) {
  const runs = [];
  const walk = (n, bold, href) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\s+/g, " ");
      if (t) runs.push({ text: t, ...(bold && { bold: true }), ...(href && { href }) });
      return;
    }
    if (n.nodeType !== 1) return;
    if (SKIP.has(n.tagName) || n.tagName.toLowerCase() === "svg" || isIcon(n)) return;
    if (n.tagName === "BR") return runs.push(keepBreaks ? BREAK : { text: " " });
    if (EMBEDS.has(n.tagName)) return report.droppedEmbeds.push({ where, src: (n.getAttribute("src") || "").slice(0, 120) });
    const nextBold = bold || n.tagName === "B" || n.tagName === "STRONG";
    const nextHref = n.tagName === "A" ? (sanitizeHref(n.getAttribute("href"), where) ?? undefined) : href;
    for (const c of n.childNodes) walk(c, nextBold, nextHref);
  };
  walk(node, false, undefined);
  if (keepBreaks) return runs;
  return tidyRuns(runs);
}

/**
 * Emojis the client doesn't want on the pages (17 Dec 2026): number keycaps ("1️⃣ By Air") and
 * pointing hands ("👉🏻 You can also…"), with their skin tones.
 */
const DROPPED_EMOJI = /[0-9#*]\uFE0F?\u20E3|[\u{1F446}-\u{1F449}\u261D][\u{1F3FB}-\u{1F3FF}]?\uFE0F?/gu;

function tidyRuns(runs) {
  runs = runs.map((r) => ({ ...r, text: r.text.replace(DROPPED_EMOJI, " ") }));
  const merged = [];
  for (const r of runs) {
    const last = merged.at(-1);
    if (last && last.bold === r.bold && last.href === r.href) last.text += r.text;
    else merged.push({ ...r });
  }
  for (const r of merged) r.text = r.text.replace(/\s+/g, " ");
  if (merged[0]) merged[0].text = merged[0].text.trimStart();
  if (merged.at(-1)) merged.at(-1).text = merged.at(-1).text.trimEnd();
  return merged.filter((r) => r.text.length > 0);
}

/**
 * A paragraph's text, split where the old site broke lines with `<br>` (17 Dec 2026). The
 * old pages wrote several paragraphs as one `<p>` with `<br><br>` between them; copying the
 * breaks as spaces glued them into one wall of text.
 */
function paragraphsOf(node, where) {
  const parts = [[]];
  for (const r of inlineOf(node, where, true)) {
    if (r === BREAK) parts.push([]);
    else parts.at(-1).push(r);
  }
  return parts.map(tidyRuns).filter((runs) => runs.some((r) => r.text.trim()));
}

const LIST_MARKER = /^[➤•▪►✔✅⭐-]\s*/u;

async function tableOf(table) {
  const rowsOf = async (rows) =>
    Promise.all(
      rows.map(async (tr) =>
        Promise.all(
          [...tr.children]
            .filter((c) => c.tagName === "TD" || c.tagName === "TH")
            .map(async (cell) => {
              const img = cell.querySelector("img");
              const out = { text: clean(cell.textContent) };
              const cs = Number(cell.getAttribute("colspan") || 1);
              const rs = Number(cell.getAttribute("rowspan") || 1);
              if (cs > 1) out.colSpan = cs;
              if (rs > 1) out.rowSpan = rs;
              const a = cell.querySelector("a[href]");
              const href = a ? sanitizeHref(a.getAttribute("href"), "table") : null;
              if (href && clean(a.textContent) === out.text) out.href = href;
              if (img) {
                const src = await localize(imgSrc(img));
                if (src) out.image = { src, alt: img.getAttribute("alt") || "" };
              }
              return out;
            }),
        ),
      ),
    );
  const own = (sel) => [...table.querySelectorAll(sel)].filter((r) => r.closest("table") === table);
  const headRows = own("thead > tr");
  const bodyRows = own("tbody > tr, :scope > tr").filter((tr) => !headRows.includes(tr));
  const caption = clean(table.querySelector(":scope > caption")?.textContent ?? "");
  const head = (await rowsOf(headRows)).filter((r) => r.some((c) => c.text || c.image));
  const rows = (await rowsOf(bodyRows)).filter((r) => r.some((c) => c.text || c.image));
  return { type: "table", ...(caption && { caption }), head, rows };
}

/* ---------------------------- cards ---------------------------------- */

const DURATION = /\b\d+\s*(?:D\s*\/\s*\d+\s*N|Days?\s*\/\s*\d+\s*Nights?|Days?|Hours?|Hrs?)\b|\b\d+\s*Day\b/i;
const PRICE = /₹\s*[\d,]+|(?:Starting From|From)\s*[\d,]+/i;

/** Internal / allowed links inside an element (deduped). */
function linksIn(el, where) {
  const hrefs = new Set();
  for (const a of el.querySelectorAll("a[href]")) {
    const h = sanitizeHref(a.getAttribute("href"), where);
    if (h && !h.startsWith("tel:") && !h.startsWith("mailto:")) hrefs.add(h);
  }
  if (el.tagName === "A") {
    const h = sanitizeHref(el.getAttribute("href"), where);
    if (h) hrefs.add(h);
  }
  return [...hrefs];
}

/** A card: one photo (or a photo strip), one destination link, short text. */
function isCard(el, where) {
  if (el.nodeType !== 1 || SKIP.has(el.tagName)) return false;
  const imgs = el.tagName === "IMG" ? [el] : [...el.querySelectorAll("img")];
  if (!imgs.length) return false;
  const text = clean(el.textContent);
  if (!text || text.length > 1400) return false;
  if (el.querySelector("table, .schema-faq")) return false;
  return linksIn(el, where).length === 1 || (el.matches(".car-card, .cab-card, [class*='car-card'], [class*='cab-card']") && !!el.querySelector("h2,h3,h4"));
}

async function cardOf(el, where) {
  const href = linksIn(el, where)[0] ?? null;
  const titleEl = el.querySelector(".card-title, .related_name, .title, .tour-title, h2, h3, h4, h5");
  const title = clean(titleEl?.textContent ?? "") || clean(el.querySelector("a")?.textContent ?? "");
  const images = [];
  for (const img of el.querySelectorAll("img")) {
    const src = await localize(imgSrc(img));
    if (src && !images.includes(src)) images.push(src);
  }
  // Remaining text lines, in order, without the title (kept verbatim).
  const lines = [];
  const seen = new Set([title]);
  const walk = (n) => {
    if (n.nodeType === 3) return;
    if (n.nodeType !== 1 || SKIP.has(n.tagName) || isIcon(n)) return;
    if (n.matches(UI_CHROME)) return;
    const hasBlockKids = [...n.children].some((c) => !["I", "SPAN", "STRONG", "B", "EM", "BR", "SMALL", "SUP", "SUB"].includes(c.tagName));
    if (!hasBlockKids || n.tagName === "P") {
      const t = clean(n.textContent);
      if (t && !seen.has(t)) {
        seen.add(t);
        lines.push(t);
      }
      return;
    }
    for (const c of n.childNodes) {
      if (c.nodeType === 3) {
        const t = clean(c.textContent);
        if (t && !seen.has(t)) {
          seen.add(t);
          lines.push(t);
        }
      } else walk(c);
    }
  };
  walk(el);
  const duration = lines.find((l) => DURATION.test(l) && l.length < 40) ?? "";
  const price = lines.find((l) => PRICE.test(l) && l.length < 80) ?? lines.find((l) => /^[\d,]+$/.test(l)) ?? "";
  // The card's button ("View Details", "Book Now"): a short link label that is not the title.
  const ctaText = [...el.querySelectorAll("a, .btn, .button, .view-details, .book-now")].map((a) => clean(a.textContent)).find((t) => t && t !== title && t.length <= 24 && !PRICE.test(t) && !DURATION.test(t)) ?? "";
  const rest = lines.filter((l) => l !== duration && l !== price && l !== ctaText);
  return { title, href, images, duration, price, lines: rest, ...(ctaText && { cta: ctaText }) };
}

async function blocksOf(nodes, where) {
  const out = [];
  const visit = async (n) => {
    if (n.nodeType === 3) {
      const t = clean(n.textContent);
      if (t) out.push({ type: "p", content: [{ text: t }] });
      return;
    }
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (SKIP.has(tag) || tag.toLowerCase() === "svg" || isIcon(n)) return;
    if (EMBEDS.has(tag)) return report.droppedEmbeds.push({ where, src: (n.getAttribute("src") || "").slice(0, 120) });
    if (n.matches(UI_CHROME)) return;
    if (getComputedDisplayNone(n)) return;

    if (/^H[1-6]$/.test(tag)) {
      const text = clean(n.textContent);
      if (text) out.push({ type: "heading", level: Number(tag[1]), text });
      return;
    }
    if (n.matches(".schema-faq")) {
      out.push({
        type: "faq",
        items: [...n.querySelectorAll(".schema-faq-section")].map((q) => ({
          question: clean(q.querySelector(".schema-faq-question")?.textContent ?? ""),
          answer: inlineOf(q.querySelector(".schema-faq-answer") ?? q, `${where} › FAQ`),
        })),
      });
      return;
    }
    // Accordion FAQs (<details><summary>) and question/answer pairs.
    if (tag === "DETAILS") {
      const q = clean(n.querySelector("summary")?.textContent ?? "");
      const ans = n.cloneNode(true);
      ans.querySelector("summary")?.remove();
      const item = { question: q, answer: inlineOf(ans, `${where} › FAQ`) };
      const last = out.at(-1);
      if (last?.type === "faq") last.items.push(item);
      else out.push({ type: "faq", items: [item] });
      return;
    }

    // Groups of cards: 2+ child elements that are each a card.
    const kids = [...n.children].filter((c) => !c.matches(UI_CHROME) && !SKIP.has(c.tagName));
    const cardKids = kids.filter((c) => isCard(c, where));
    const sliderLike = /(slider|carousel|cards?|package|tour-list|grid)/i.test(n.getAttribute("class") || "");
    if ((cardKids.length >= 2 && cardKids.length >= kids.length - 1) || (cardKids.length === 1 && kids.length === 1 && sliderLike)) {
      // A heading inside the group comes first.
      for (const c of kids) if (!cardKids.includes(c)) await visit(c);
      const items = [];
      for (const c of cardKids) items.push(await cardOf(c, where));
      const last = out.at(-1);
      if (last?.type === "cards") last.items.push(...items);
      else out.push({ type: "cards", items });
      return;
    }

    if (tag === "TABLE") {
      const innerTables = [...n.querySelectorAll("table")];
      const ownCells = [...n.querySelectorAll("td,th")].filter((c) => c.closest("table") === n);
      if (innerTables.length && !ownCells.some((c) => clean(c.textContent))) {
        for (const t of innerTables.filter((t) => t.parentElement.closest("table") === n)) await visit(t);
        return;
      }
      const t = await tableOf(n);
      if (t.head.length || t.rows.length) out.push(t);
      return;
    }
    if ((tag === "FIGURE" || n.matches(".wp-block-image")) && !n.querySelector("table")) {
      const img = n.querySelector("img");
      const src = await localize(imgSrc(img));
      const caption = clean(n.querySelector("figcaption")?.textContent ?? "");
      if (src) out.push({ type: "image", src, alt: img.getAttribute("alt") || "", ...(caption && { caption }) });
      else if (caption) out.push({ type: "p", content: [{ text: caption }] });
      return;
    }
    if (tag === "IMG") {
      const src = await localize(imgSrc(n));
      if (src) out.push({ type: "image", src, alt: n.getAttribute("alt") || "" });
      return;
    }
    if (tag === "UL" || tag === "OL") {
      const items = [...n.children]
        .filter((li) => li.tagName === "LI")
        .map((li) => {
          const runs = inlineOf(li, where);
          if (runs[0]) runs[0].text = runs[0].text.replace(LIST_MARKER, "");
          return runs.filter((r) => r.text);
        })
        .filter((r) => r.length);
      if (items.length) out.push({ type: "list", ordered: tag === "OL", items });
      return;
    }
    if (tag === "A" && !n.querySelector(BLOCK_SELECTOR)) {
      const href = sanitizeHref(n.getAttribute("href"), where);
      const label = clean(n.textContent);
      if (label && href) out.push({ type: "button", label, href });
      else if (label) report.warnings.push(`${where}: link "${label}" dropped (${n.getAttribute("href")})`);
      return;
    }
    if (tag === "P" || ((tag === "DIV" || tag === "SPAN" || tag === "STRONG" || tag === "B" || tag === "EM" || tag === "I" || tag === "BLOCKQUOTE") && !n.querySelector(BLOCK_SELECTOR))) {
      for (const content of paragraphsOf(n, where)) out.push({ type: "p", content });
      return;
    }
    await visitChildren(n);
  };
  const visitChildren = async (el) => {
    for (const c of el.childNodes) await visit(c);
  };
  for (const n of nodes) await visit(n);
  return out;
}

/** Inline `display:none` blocks are hidden on the live site (old drafts left in the HTML). */
function getComputedDisplayNone(el) {
  return /display\s*:\s*none/i.test(el.getAttribute("style") || "");
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

function templateOf(doc) {
  const cls = doc.body.getAttribute("class") || "";
  return (
    cls.match(/page-template-([a-z0-9-]+)/)?.[1] ??
    (cls.includes("single-places") ? "place" : cls.includes("post-type-archive-places") ? "places-archive" : "default")
  );
}

async function parsePage(html, urlPath) {
  const doc = new JSDOM(html, { virtualConsole: new VirtualConsole() }).window.document;
  const where = urlPath;
  const head = doc.head;
  const robots = head.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
  const seo = {
    title: (head.querySelector("title")?.textContent ?? "").trim(),
    description: head.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
    canonical: new URL(head.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? SITE + urlPath, SITE).pathname,
    ...(robots && { robots }),
  };
  const ogImage = head.querySelector('meta[property="og:image"]')?.getAttribute("content");
  const template = templateOf(doc);

  const main = doc.querySelector("main") ?? doc.querySelector("#primary") ?? doc.body;
  // Drop the theme's sidebars / query forms / related-post widgets outside the article.
  main.querySelectorAll("aside, .widget-area, .sidebar, form").forEach((e) => e.remove());

  const blocks = await blocksOf([...main.childNodes], where);
  // A cover photo at the very top (multi-template) becomes the page's hero.
  let hero = null;
  if (blocks[0]?.type === "image") hero = blocks.shift();
  if (!hero && ogImage) {
    const src = await localize(ogImage);
    if (src) hero = { type: "image", src, alt: "" };
  }
  return { url: urlPath, key: keyOf(urlPath), template, seo, hero: hero ? { src: hero.src, alt: hero.alt } : null, blocks };
}

/* ------------------------------------------------------------------ */

async function listPaths() {
  const out = [];
  for (const map of ["page-sitemap.xml", "places-sitemap.xml"]) {
    const res = await fetch(`${SITE}/${map}`, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    out.push(...[...(await res.text()).matchAll(/<loc>https:\/\/www\.kajaawa\.com(\/[^<]*)<\/loc>/g)].map((m) => m[1]));
  }
  // Blog posts (not in the Yoast sitemaps, but live).
  for (let page = 1; ; page++) {
    const res = await fetch(`${SITE}/wp-json/wp/v2/posts?per_page=100&page=${page}&_fields=link`, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) break;
    const posts = await res.json();
    out.push(...posts.map((p) => new URL(p.link).pathname));
    if (posts.length < 100) break;
  }
  // Home page has its own snapshot; listed elsewhere too.
  return [...new Set(out)].filter((p) => p !== "/");
}

async function loadPage(urlPath) {
  if (fromDir) {
    const file = path.join(fromDir, `${keyOf(urlPath)}.html`);
    return { status: (await exists(file)) ? 200 : 404, html: (await exists(file)) ? await readFile(file, "utf8") : "" };
  }
  const res = await fetch(`${SITE}${urlPath}`, { headers: { "user-agent": USER_AGENT }, redirect: "manual", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  return { status: res.status, location: res.headers.get("location"), html: res.status === 200 ? await res.text() : "" };
}

async function main() {
  let paths = await listPaths();
  if (only) paths = paths.filter((p) => keyOf(p) === only);
  await mkdir(OUT_DIR, { recursive: true });
  const index = [];
  for (const p of paths) {
    const page = await loadPage(p);
    if (page.status !== 200) {
      report.warnings.push(`${p}: HTTP ${page.status}${page.location ? ` → ${page.location}` : ""} — skipped`);
      continue;
    }
    const parsed = await parsePage(page.html, p);
    await writeFile(path.join(OUT_DIR, `${parsed.key}.json`), `${JSON.stringify(parsed, null, 2)}\n`);
    index.push({ url: p, key: parsed.key, template: parsed.template });
    console.log(`${p}: ${parsed.template}, ${parsed.blocks.length} blocks`);
  }
  if (!only) {
    index.sort((a, b) => a.url.localeCompare(b.url));
    await writeFile(path.join(OUT_DIR, "index.json"), `${JSON.stringify({ capturedAt: new Date().toISOString(), pages: index }, null, 2)}\n`);
  }
  console.log(`\nWrote ${index.length} pages`);
  console.log(`Dropped links (${report.droppedLinks.length}):`);
  for (const d of report.droppedLinks) console.log(`  - ${d.where}: ${d.href} (${d.reason})`);
  console.log(`Dropped embeds (${report.droppedEmbeds.length}):`);
  for (const d of report.droppedEmbeds) console.log(`  - ${d.where}: ${d.src}`);
  console.log(`Warnings (${report.warnings.length}):`);
  for (const w of report.warnings) console.log(`  - ${w}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
