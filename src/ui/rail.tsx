"use client";

/**
 * Horizontal rail built on native scrolling + scroll-snap (fast, touch-native,
 * keyboard-scrollable). Adds: arrow buttons (top right, tablet up) and click-drag
 * for mouse users. Clicks that end a drag are swallowed so cards don't open.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "@/ui/icons";

const DRAG_THRESHOLD_PX = 6;

export type RailHeading = {
  id: string;
  title: string;
  action?: ReactNode;
  /** Shown under the title row (e.g. filter chips). */
  below?: ReactNode;
  /** The page's main heading (h1) instead of a section heading (h2), e.g. at the top of /tours/. */
  main?: boolean;
  /** Its type size; the standard section title size when absent. */
  size?: string;
};

/**
 * `heading`: the section title is drawn by the rail, with the arrows at its right
 * (tablet up), instead of a progress line and arrows under the cards.
 */
export function Rail({ label, children, heading }: { label: string; children: ReactNode; heading?: RailHeading }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: false });
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ atStart: el.scrollLeft <= 2, atEnd: el.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const page = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = scroller.current;
    if (!el) return;
    drag.current = { active: true, moved: false, startX: e.clientX, startScroll: el.scrollLeft };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    const state = drag.current;
    if (!el || !state.active) return;
    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      state.moved = true;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = "true"; // disables snap while dragging (see className)
    }
    if (state.moved) el.scrollLeft = state.startScroll - dx;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    if (!el || !drag.current.active) return;
    drag.current.active = false;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    delete el.dataset.dragging;
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };

  const arrows = (
    <div className="flex gap-2">
      <RailButton label="Previous" disabled={edges.atStart} onClick={() => page(-1)}>
        <ArrowLeftIcon />
      </RailButton>
      <RailButton label="Next" disabled={edges.atEnd} onClick={() => page(1)}>
        <ArrowRightIcon />
      </RailButton>
    </div>
  );

  const HeadingTag = heading?.main ? "h1" : "h2";
  return (
    <div className={`flex flex-col ${heading ? "gap-5 md:gap-6" : "md:gap-5"}`}>
      {heading ? (
        <div className="wrap flex items-end justify-between gap-4 md:gap-8">
          <HeadingTag id={heading.id} className={`scroll-mt-28 min-w-0 flex-1 font-display font-bold tracking-[-0.03em] ${heading.size ?? "text-title"}`}>
            {heading.title}
          </HeadingTag>
          <div className="flex shrink-0 items-center gap-6 pb-1">
            {heading.action}
            <div className="hidden md:block">{arrows}</div>
          </div>
        </div>
      ) : (
        /* No heading: the arrows sit above the row, on the right (desktop). */
        <div className="wrap hidden justify-end md:flex">{arrows}</div>
      )}
      {heading?.below}
      <div
        ref={scroller}
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={measure}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        // `relative` makes this the containing block, so absolutely positioned children
        // (e.g. sr-only text) are clipped by the rail instead of widening the whole page.
        className="scrollbar-none relative flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain scroll-px-(--gutter-x) px-[max(var(--gutter-x),env(safe-area-inset-left,0px))] pb-2 select-none data-dragging:snap-none data-dragging:cursor-grabbing md:cursor-grab md:gap-7"
      >
        {children}
        {/* Trailing spacer so the last card can snap with a gutter after it. */}
        <div aria-hidden="true" className="w-px shrink-0" />
      </div>

    </div>
  );
}

function RailButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-10 place-items-center rounded-full border border-ink/20 text-lg transition-colors hover:border-ink hover:bg-ink hover:text-fog disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
