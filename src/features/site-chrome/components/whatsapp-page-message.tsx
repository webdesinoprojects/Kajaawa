"use client";

/**
 * The general WhatsApp links say which page the visitor was on (client request, 19 Dec 2026),
 * so the team knows what the query is about. A link opts in with `data-wa-page`; at the
 * moment it is tapped, its message becomes:
 *
 *   Hi Kajaawa, I have a query about Guwahati to Shillong Cabs.
 *   Page: https://www.kajaawa.com/cars/guwahati-to-shillong-cabs/
 *   My query:
 *
 * and the visitor types the rest in WhatsApp. The page is its main heading (else the tab
 * title without " | Kajaawa"), and its address without anything after "?" or "#". Without
 * JavaScript the link keeps the plain message it was drawn with. Links that already carry
 * their own message (a package, a booking) don't opt in.
 */
import { useEffect } from "react";

const BRAND = /\s*[|–-]\s*Kajaawa\s*$/i;

function pageName(): string {
  // Its text pieces joined with spaces, so lines drawn as separate pieces keep their spaces
  // ("Local Cabs" + "and Hotel" on the home page), in the typed letter case.
  const heading = document.querySelector("main h1, h1");
  const pieces: string[] = [];
  if (heading) {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) pieces.push(node.textContent ?? "");
  }
  const h1 = pieces.join(" ").replace(/\s+/g, " ").trim();
  return h1 || document.title.replace(BRAND, "").trim() || "your website";
}

/** The message for the page the visitor is on. Safe to call only in the browser. */
export function pageWhatsAppText(): string {
  const url = `${location.origin}${location.pathname}`;
  return `Hi Kajaawa, I have a query about ${pageName()}.\nPage: ${url}\nMy query: `;
}

function withText(href: string, text: string): string {
  const url = new URL(href);
  url.searchParams.set("text", text);
  return url.toString();
}

/** Mounted once on every page (SiteShell). */
export function WhatsAppPageMessage() {
  useEffect(() => {
    const update = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[data-wa-page]");
      if (link instanceof HTMLAnchorElement) link.href = withText(link.href, pageWhatsAppText());
    };
    // Capture: the address is set before the browser follows the link (also a middle click).
    document.addEventListener("click", update, true);
    document.addEventListener("auxclick", update, true);
    return () => {
      document.removeEventListener("click", update, true);
      document.removeEventListener("auxclick", update, true);
    };
  }, []);
  return null;
}
