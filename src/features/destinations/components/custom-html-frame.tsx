"use client";

/**
 * The admin's own HTML design for a section (Tours, Things to do and Attractions pages'
 * "Important information", 16 Dec 2026), shown in a sandboxed frame:
 * - no script in it runs (the sandbox leaves out "allow-scripts"), so pasted code can't
 *   act on the visitor's page or session;
 * - its <style> only styles the frame, never the rest of the site;
 * - links open in the same tab (or a new one with target="_blank"), on a click only.
 * The frame grows to its content's height, and follows it when the width changes.
 */
import { useCallback, useEffect, useRef, useState } from "react";

const BASE_STYLE =
  "html,body{margin:0;padding:0;background:transparent}" +
  "body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#13201c;line-height:1.55;overflow:hidden}" +
  "img,video{max-width:100%;height:auto}";

const documentFor = (html: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><style>${BASE_STYLE}</style></head><body>${html}</body></html>`;

export function CustomHtmlFrame({ html, title }: { html: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(240);

  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc?.documentElement) return;
    setHeight(Math.max(40, Math.ceil(doc.documentElement.scrollHeight)));
  }, []);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let observer: ResizeObserver | null = null;
    const onLoad = () => {
      measure();
      const body = el.contentDocument?.body;
      if (!body) return;
      observer?.disconnect();
      observer = new ResizeObserver(measure);
      observer.observe(body);
      // Photos inside load after the frame: measure again as each one arrives.
      for (const img of Array.from(el.contentDocument!.images)) img.addEventListener("load", measure);
    };
    el.addEventListener("load", onLoad);
    if (el.contentDocument?.readyState === "complete") onLoad();
    return () => {
      el.removeEventListener("load", onLoad);
      observer?.disconnect();
    };
  }, [html, measure]);

  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={documentFor(html)}
      // Same origin so this page can read its height; no "allow-scripts", so nothing in it runs.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
      loading="lazy"
      style={{ height }}
      className="block w-full border-0"
    />
  );
}
