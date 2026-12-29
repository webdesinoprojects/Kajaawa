"use client";

/**
 * One row that scrolls sideways when its items don't all fit, instead of going onto new lines
 * (attractions of an itinerary day, client request, 29 Dec 2026). Swipe on a phone; arrows at the
 * ends for a mouse, only while there is more that way. An item added at the end is scrolled into
 * sight. Its children are <li>s.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/ui/icons";

export function ScrollRow({ label, count, children, className = "gap-2" }: { label: string; /** How many items it has. */ count: number; children: ReactNode; /** The gap between items, and any side padding. */ className?: string }) {
  const ref = useRef<HTMLOListElement>(null);
  const before = useRef(count);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const measure = () => {
      const left = row.scrollLeft > 4;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    if (count > before.current) row.scrollTo({ left: row.scrollWidth });
    before.current = count;
    // Also measures once now, and again when a hidden row (another tab) gets its size.
    const sizes = new ResizeObserver(measure);
    sizes.observe(row);
    for (const item of row.children) sizes.observe(item);
    row.addEventListener("scroll", measure, { passive: true });
    return () => {
      sizes.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [count]);

  const arrow = (side: "left" | "right") =>
    more[side] ? (
      <button
        type="button"
        aria-label={`${side === "left" ? "Back" : "More"}: ${label}`}
        onClick={() => ref.current?.scrollBy({ left: (side === "left" ? -0.8 : 0.8) * ref.current.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
        className={`absolute top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-ink/15 bg-white text-ink shadow-md transition-colors hover:bg-ink hover:text-fog pointer-coarse:hidden ${side === "left" ? "-left-2.5" : "-right-2.5"}`}
      >
        <ChevronDownIcon className={side === "left" ? "rotate-90" : "-rotate-90"} />
      </button>
    ) : null;

  return (
    <div className="relative min-w-0">
      <ol ref={ref} aria-label={label} className={`scrollbar-none flex overflow-x-auto overscroll-x-contain *:shrink-0 *:whitespace-nowrap ${className}`}>
        {children}
      </ol>
      {arrow("left")}
      {arrow("right")}
    </div>
  );
}
