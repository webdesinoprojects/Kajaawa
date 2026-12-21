"use client";

/**
 * No "#" ever shows in the address bar (client request, 21 Dec 2026).
 *
 * - A link to a place on the same page ("#reviews", "#content"…) scrolls there without
 *   writing the "#" into the address. Links whose own handler already acted (the enquiry
 *   popup, SmoothAnchor) are left alone.
 * - A link to another page that should land on a section carries `data-scroll-to="tours"`
 *   instead of "…/#tours": the section is scrolled to once that page is in.
 * - An address that still arrives with a "#" (old bookmarks, other sites) is scrolled to
 *   and then cleaned.
 */
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

const KEY = "scroll-to";

/** The visible element with this id: Next may keep the page it came from (hidden) with the same id. */
function visibleTarget(id: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[id="${CSS.escape(id)}"]`);
  for (const el of all) if (el.getClientRects().length) return el;
  return all[0] ?? null;
}

function scrollToId(id: string, smooth: boolean) {
  const target = visibleTarget(id);
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // scrollIntoView keeps the section's scroll margin (under the sticky header).
  target.scrollIntoView({ block: "start", behavior: smooth && !reduce ? "smooth" : "auto" });
  // "Skip to content": move focus there too, as the plain link would.
  if (target.id === "content") {
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
}

/** The section the link that opened this page asked for, if it was for this page. */
function readAsked(): string {
  try {
    const { path, id } = JSON.parse(sessionStorage.getItem(KEY) ?? "null") ?? {};
    return path === location.pathname && typeof id === "string" ? id : "";
  } catch {
    return "";
  }
}

function Watcher() {
  const pathname = usePathname();
  // "?loc=guwahati" on the same path is a new page too (taxi packages).
  const search = useSearchParams().toString();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      // To another page, landing on a section (its own Link does the navigating).
      const scrollTo = link.getAttribute("data-scroll-to");
      if (scrollTo) {
        // Kept with the page it is for, so the page being left never takes it. (Next's Link has
        // already cancelled the plain click to navigate itself, so that is not checked here.)
        sessionStorage.setItem(KEY, JSON.stringify({ path: new URL(link.href, location.href).pathname, id: scrollTo }));
        return;
      }
      if (e.defaultPrevented) return;
      const url = new URL(link.href, location.href);
      if (!url.hash || url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search) return;
      e.preventDefault();
      scrollToId(decodeURIComponent(url.hash.slice(1)), true);
    };
    // Only the "#" part of the address changed (typed, or Back to an old entry): go there, clean it.
    const onHashChange = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id) return;
      history.replaceState(history.state, "", `${location.pathname}${location.search}`);
      scrollToId(id, false);
    };
    // Bubble phase: runs after the link's own handlers (they may already have acted).
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  // On each page: a section asked for by the link that opened it, or a "#" in the address.
  useEffect(() => {
    const hash = window.location.hash ? decodeURIComponent(window.location.hash.slice(1)) : "";
    const asked = readAsked();
    const id = asked || hash;
    if (!id) return;
    // Wait (up to ~3s) until the new page shows the section: the page it came from may still
    // be on screen for a moment. Then one more frame, after Next's own scroll to the top.
    let tries = 0;
    let frame = 0;
    const look = () => {
      // Next writes the address (with its "#") after this runs on a fresh load: clean it a frame on.
      if (location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}`);
      const target = visibleTarget(id);
      if (target?.getClientRects().length && !target.closest("[hidden]")) {
        sessionStorage.removeItem(KEY);
        frame = requestAnimationFrame(() => scrollToId(id, false));
      } else if (++tries < 180) frame = requestAnimationFrame(look);
      else sessionStorage.removeItem(KEY);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [pathname, search]);

  return null;
}

export function HashFreeLinks() {
  return (
    <Suspense fallback={null}>
      <Watcher />
    </Suspense>
  );
}
