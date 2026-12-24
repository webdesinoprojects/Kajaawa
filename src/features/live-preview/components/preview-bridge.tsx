"use client";

/**
 * Runs inside the live preview's frame. Listens to the editor (redraw, scroll to a part, pick a
 * package) and makes the page safe to click around in: nothing can be sent, booked or paid, and
 * links don't leave the page. Pop-ups, photos, tabs and packages still work, so they can be seen.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { inPreviewFrame, type FromFrame, type ToFrame } from "../live-preview";

const tell = (message: FromFrame) => window.parent.postMessage(message, window.location.origin);

export function PreviewBridge() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [seq, setSeq] = useState(0);
  const last = useRef<{ target?: string; pick?: number }>({});

  // The redraw asked for is on screen: tell the editor, and pick its package again (a changed
  // package is drawn as the first one).
  useEffect(() => {
    if (!inPreviewFrame() || pending || !seq) return;
    pickPackage(last.current.pick);
    tell({ type: "kajaawa-preview:shown", seq });
  }, [pending, seq]);

  useEffect(() => {
    if (!inPreviewFrame()) return;
    const onMessage = (e: MessageEvent<ToFrame>) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data;
      if (m?.type === "kajaawa-preview:refresh") {
        startTransition(() => {
          setSeq(m.seq);
          router.refresh();
        });
      } else if (m?.type === "kajaawa-preview:show") {
        last.current = { target: m.target, pick: m.pick ?? last.current.pick };
        pickPackage(last.current.pick);
        // After the picked package is drawn: its day plan may be longer or shorter.
        const target = m.target;
        if (target) setTimeout(() => showPart(target), 60);
      }
    };

    // On `window`, before the page's own handlers.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      // Links within the page (its sections, the enquiry and booking pop-ups) work as usual.
      if (url.origin === window.location.origin && url.pathname === window.location.pathname && (url.hash || link.hasAttribute("data-book-online"))) return;
      e.preventDefault();
      e.stopPropagation();
      tell({ type: "kajaawa-preview:blocked", what: "link" });
    };
    const onSubmit = (e: SubmitEvent) => {
      e.preventDefault();
      e.stopPropagation();
      tell({ type: "kajaawa-preview:blocked", what: "form" });
    };
    // Whatever a button does by itself: nothing that changes anything leaves the preview.
    const realFetch = window.fetch;
    window.fetch = (input, init) => {
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (method === "GET" || method === "HEAD") return realFetch(input, init);
      tell({ type: "kajaawa-preview:blocked", what: "form" });
      return Promise.reject(new TypeError("Nothing is sent from the preview."));
    };

    window.addEventListener("message", onMessage);
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    tell({ type: "kajaawa-preview:ready" });
    return () => {
      window.fetch = realFetch;
      window.removeEventListener("message", onMessage);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
    };
  }, [router]);

  return null;
}

let settle: ReturnType<typeof setTimeout> | undefined;

/** Brings a part of the page into view: a short way smoothly, a long way at once (a slow scroll fell behind the form). */
function showPart(target: string) {
  clearTimeout(settle);
  // "end": the last parts above the footer. Others stop below the fixed header.
  const el = target === "top" ? null : document.querySelector<HTMLElement>(target === "end" ? "footer" : target);
  if (target !== "top" && !el) return; // this page has no such part now (an empty row is hidden)
  const top = !el ? -window.scrollY : el.getBoundingClientRect().top - (target === "end" ? window.innerHeight * 0.85 : 0);
  const go = (behavior: ScrollBehavior) => {
    if (!el) return window.scrollTo({ top: 0, behavior });
    if (target === "end") return window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - window.innerHeight * 0.85, behavior });
    if (getComputedStyle(el).scrollMarginTop === "0px") el.style.scrollMarginTop = "8rem";
    el.scrollIntoView({ behavior, block: "start" });
  };
  if (Math.abs(top) < window.innerHeight * 1.5) return go("smooth");
  go("instant");
  // Photos on the way load now and move things: line it up once more.
  settle = setTimeout(() => go("instant"), 500);
}

/** Picks the nth package as a visitor would. */
function pickPackage(index: number | undefined) {
  if (index === undefined) return;
  const radio = document.querySelectorAll<HTMLInputElement>('#packages-options input[type="radio"]')[index];
  if (radio && !radio.checked) radio.click();
}
