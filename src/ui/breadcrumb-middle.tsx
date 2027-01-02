"use client";

/**
 * The middle steps of a breadcrumb, between "Home" and the page itself. On a phone a trail that
 * fits on one line shows whole. One that doesn't hides its first step behind "…", and only that
 * one (client request, 31 Dec 2026; before, as many as needed): "Home › … › Meghalaya › Things to
 * Do". When that isn't enough either, the line scrolls sideways instead of breaking or hiding
 * more; "Destinations" then stays hidden, any other step shows.
 * Every step is always in the HTML, so Google reads the full trail; hiding is only CSS, and the
 * "…" itself is drawn by CSS, never in the text. Tapping it shows them all. From tablet up they always show.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MAX_HIDDEN } from "./breadcrumb-fit";

const widthOf = (el: Element) => el.getBoundingClientRect().width;

/** How many middle steps must hide for the trail to fit its line, from the real widths; `hiddenWhenLong` if it can't fit. */
function stepsToHide(dots: HTMLElement, hiddenWhenLong: number): number {
  const list = dots.parentElement;
  if (!list) return 0;
  const items = Array.from(list.children) as HTMLElement[];
  const middle = items.slice(items.indexOf(dots) + 1, -1);

  // Everything on one line for the moment of measuring; put back before the browser paints.
  list.style.whiteSpace = "nowrap";
  for (const el of [dots, ...middle]) el.style.display = "inline";
  const dotsWidth = widthOf(dots);
  const middleWidths = middle.map(widthOf);
  let needed = items.reduce((sum, el) => sum + widthOf(el), 0) - dotsWidth;
  list.style.whiteSpace = "";
  for (const el of [dots, ...middle]) el.style.display = "";

  const { paddingLeft, paddingRight } = getComputedStyle(list);
  const room = widthOf(list) - parseFloat(paddingLeft) - parseFloat(paddingRight);
  let hide = 0;
  while (hide < Math.min(MAX_HIDDEN, middle.length) && needed > room) {
    needed += (hide === 0 ? dotsWidth : 0) - middleWidths[hide];
    hide += 1;
  }
  return needed > room ? hiddenWhenLong : hide;
}

export function BreadcrumbMiddle({
  steps,
  initialHidden,
  hiddenWhenLong,
  linkClassName,
}: {
  steps: { label: string; href?: string; scrollTo?: string }[];
  /** The server's guess at how many hide, shown until the real widths are known. */
  initialHidden: number;
  /** How many hide when the trail is too long for one line even so, and the line scrolls. */
  hiddenWhenLong: number;
  linkClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const [measured, setMeasured] = useState<number | null>(null);
  const dots = useRef<HTMLLIElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const hidden = open ? 0 : (measured ?? initialHidden);

  // Measured again when the trail changes, the line's width changes or the web font arrives.
  const trailKey = steps.map((s) => s.label).join("›");
  useLayoutEffect(() => {
    const el = dots.current;
    const list = el?.parentElement;
    if (!el || !list) return;
    let live = true;
    const measure = () => {
      if (live) setMeasured(stepsToHide(el, hiddenWhenLong));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [trailKey, hiddenWhenLong]);

  // "…" is gone once tapped, so the keyboard goes on from the first step it showed.
  useEffect(() => {
    if (open) first.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <li ref={dots} className={hidden > 0 ? "inline md:hidden" : "hidden"}>
        <button
          type="button"
          aria-expanded={false}
          aria-label="Show the hidden breadcrumb links"
          onClick={() => setOpen(true)}
          className={`-my-2 cursor-pointer rounded-md px-2 py-2 font-semibold before:content-['…'] ${linkClassName}`}
        />
        <span aria-hidden="true" className="mr-0.5 before:content-['›']" />{" "}
      </li>
      {steps.map((s, i) => (
        <li key={`${s.label}-${s.href ?? ""}`} className={i < hidden ? "hidden md:inline" : "inline"}>
          {s.href ? (
            <a ref={i === 0 ? first : undefined} href={s.href} data-scroll-to={s.scrollTo} className={linkClassName}>
              {s.label}
            </a>
          ) : (
            <span>{s.label}</span>
          )}
          <span aria-hidden="true" className="mr-0.5 ml-1.5">
            ›
          </span>{" "}
        </li>
      ))}
    </>
  );
}
