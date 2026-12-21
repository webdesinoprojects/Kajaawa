"use client";

/**
 * In-page section bar, pinned under the header. Highlights the section in view
 * and scrolls the active link into view on narrow screens.
 */
import { useEffect, useRef, useState } from "react";

export type SectionLink = { id: string; label: string };

export function SectionNav({ links }: { links: SectionLink[] }) {
  const [active, setActive] = useState(links[0]?.id ?? "");
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // The active section is the last one whose top has passed a line 35% down the screen. Reading
    // the tops on scroll (not "the topmost section on screen") also works for sections that sit
    // inside another one: Itinerary and Stays are inside Packages, and win once reached.
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.35;
      let best = "";
      for (const { id } of links) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) best = id;
      }
      setActive(best || (links[0]?.id ?? ""));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [links]);

  // Slide the bar's own row so the active link sits in the middle. Only the row moves:
  // scrollIntoView also scrolled the whole page down to this bar as a tour page opened, so the
  // page started at the photos instead of the top (client report, 21 Dec 2026).
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (!list || !link) return;
    const box = list.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    const left = list.scrollLeft + item.left - box.left - (box.width - item.width) / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  return (
    <nav aria-label="On this page" className="sticky top-[calc(var(--header-h)+env(safe-area-inset-top,0px))] z-30 mt-10 border-y border-ink/10 bg-fog/90 backdrop-blur-md md:top-(--header-h)">
      <ul ref={listRef} className="wrap scrollbar-none flex gap-1 overflow-x-auto">
        {links.map((l) => (
          <li key={l.id} className="shrink-0">
            <a
              href={`#${l.id}`}
              data-id={l.id}
              aria-current={active === l.id ? "location" : undefined}
              className="relative block px-3 py-3.5 font-display text-[0.92rem] font-medium text-moss transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-mandarin after:transition-transform after:duration-500 after:ease-out-expo hover:text-ink aria-[current]:text-ink aria-[current]:after:scale-x-100"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
