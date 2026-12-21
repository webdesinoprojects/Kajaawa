"use client";

/**
 * Photo mosaic (desktop) / snap rail (phones) + a full-screen lightbox.
 * Both the inline mobile rail and the lightbox support touch/trackpad/wheel
 * scrolling, mouse click-drag, prev/next buttons, and keyboard arrows.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { BlurImage as Image } from "@/ui/blur-image";
import { ArrowLeftIcon, ArrowRightIcon, CrossIcon, GridIcon } from "@/ui/icons";
import { useBackToClose } from "@/ui/use-back-to-close";

export type GalleryPhoto = { src: string; alt: string };

const TILE = "group relative block h-full w-full cursor-pointer overflow-hidden bg-cloud focus-visible:outline-offset-[-3px]";
const IMG = "object-cover transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.02]";
const DRAG_THRESHOLD_PX = 6;

function mosaicGridClass(count: number): string {
  if (count <= 1) return "grid-cols-1 aspect-[16/7]";
  if (count === 2) return "grid-cols-2 aspect-[16/6]";
  if (count === 3) return "grid-cols-3 grid-rows-2 aspect-[16/6]";
  return "grid-cols-4 grid-rows-2 aspect-[16/5]";
}

function mosaicTileClass(index: number, count: number): string {
  if (count <= 1) return "";
  if (count === 2) return "";
  if (count === 3) return index === 0 ? "col-span-2 row-span-2" : "";
  if (count === 4) return index === 0 ? "col-span-2 row-span-2" : index === 1 ? "row-span-2" : "";
  return index === 0 ? "col-span-2 row-span-2" : "";
}

/**
 * `compact` (attraction pages): a row of up to four small tiles on tablet up,
 * and smaller cards on phones.
 */
export function ExperienceGallery({ photos, title, compact = false }: { photos: GalleryPhoto[]; title: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const show = (i: number) => {
    setIndex(i);
    setOpen(true);
  };
  const visible = photos.slice(0, 5);
  const count = visible.length;

  return (
    <section aria-label="Photos" className="pt-10 md:pt-14">
      <GalleryMobileRail photos={photos} onOpen={show} compact={compact} />

      {compact ? (
        <div className="wrap hidden md:block">
          <div className="grid grid-cols-4 gap-2">
            {photos.slice(0, 4).map((p, i) => (
              <button key={`${p.src}-${i}`} type="button" onClick={() => show(i)} className={`${TILE} aspect-[4/3] rounded-xl`} aria-label={`Open photo ${i + 1}: ${p.alt}`}>
                <Image src={p.src} alt="" fill fetchPriority={i === 0 ? "high" : "auto"} sizes="(min-width: 1440px) 340px, 24vw" className={IMG} />
                {i === 3 && photos.length > 4 ? (
                  <span className="absolute inset-0 grid place-items-center bg-ink/45 font-display text-[1.1rem] font-semibold text-fog">+{photos.length - 4} photos</span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="wrap hidden md:block">
          <div className={`relative grid gap-1 overflow-hidden rounded-xl ${mosaicGridClass(count)}`}>
            {visible.map((p, i) => (
              <button
                key={`${p.src}-${i}`}
                type="button"
                onClick={() => show(i)}
                className={`${TILE} ${mosaicTileClass(i, count)}`}
                aria-label={`Open photo ${i + 1}${p.alt ? `: ${p.alt}` : ""}`}
              >
                <Image
                  src={p.src}
                  alt=""
                  fill
                  fetchPriority={i === 0 ? "high" : "auto"}
                  sizes={i === 0 && count > 1 ? "(min-width: 1600px) 800px, 50vw" : count <= 1 ? "(min-width: 1600px) 1600px, 100vw" : "25vw"}
                  className={IMG}
                />
              </button>
            ))}
            {photos.length > 1 ? (
              <button
                type="button"
                onClick={() => show(0)}
                className="absolute right-4 bottom-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-fog px-5 py-2.5 font-display text-[1rem] font-semibold text-ink shadow-[0_6px_20px_-8px_rgb(8_44_41/0.5)] transition-transform duration-300 ease-out-expo hover:-translate-y-px"
              >
                <GridIcon />
                Gallery
              </button>
            ) : null}
          </div>
        </div>
      )}

      <Lightbox photos={photos} title={title} open={open} onOpenChange={setOpen} index={index} setIndex={setIndex} />
    </section>
  );
}

/**
 * Horizontally scrollable snap strip for narrow viewports (plus prev/next buttons
 * and mouse drag support). Shared by experience, tour, attraction, and taxi-package pages.
 */
export function GalleryMobileRail({
  photos,
  onOpen,
  compact = false,
  bleed = false,
  badgeLabel,
}: {
  photos: GalleryPhoto[];
  onOpen: (i: number) => void;
  compact?: boolean;
  /** True when rendered inside a `.wrap` container that needs negative gutter margins. */
  bleed?: boolean;
  /** Optional label for the button at the bottom-right (e.g. "All 5 photos"). */
  badgeLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });

  const syncCurrent = useCallback(() => {
    const el = ref.current;
    if (!el || photos.length <= 1) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
      setCurrent(photos.length - 1);
      return;
    }
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < photos.length; i++) {
      const child = el.children[i] as HTMLElement | undefined;
      if (!child) continue;
      const dist = Math.abs(child.offsetLeft - pad - el.scrollLeft);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setCurrent(best);
  }, [photos.length]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || photos.length <= 1) return;
    const el = ref.current;
    if (!el) return;
    drag.current = { active: true, moved: false, startX: e.clientX, startScroll: el.scrollLeft };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    const state = drag.current;
    if (!el || !state.active) return;
    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      state.moved = true;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = "true";
    }
    if (state.moved) el.scrollLeft = state.startScroll - dx;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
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

  const count = photos.length;
  const edgeOffset = compact && !bleed ? "left-[calc(var(--gutter-x)+0.75rem)]" : "left-3";
  const rightOffset = compact && !bleed ? "right-[calc(var(--gutter-x)+0.75rem)]" : "right-3";

  return (
    <div className={`relative md:hidden ${bleed ? "-mx-(--gutter-x)" : ""}`}>
      <div
        ref={ref}
        onScroll={syncCurrent}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className={`scrollbar-none relative flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain select-none data-dragging:snap-none data-dragging:cursor-grabbing ${compact ? "gap-3 scroll-px-(--gutter-x) px-(--gutter-x)" : ""}`}
      >
        {photos.map((p, i) => (
          <button
            key={`${p.src}-${i}`}
            type="button"
            onClick={() => onOpen(i)}
            aria-label={`Open photo ${i + 1}${p.alt ? `: ${p.alt}` : ""}`}
            className={`relative aspect-[4/3] shrink-0 ${compact ? "w-[62%] rounded-xl" : "w-full snap-always"} cursor-pointer snap-start overflow-hidden bg-cloud`}
          >
            <Image
              src={p.src}
              alt=""
              fill
              sizes={compact ? "62vw" : "100vw"}
              fetchPriority={i === 0 ? "high" : "auto"}
              // Load ahead only once someone has swiped: this rail is hidden on desktop and must not download there.
              loading={current > 0 && i <= current + 2 ? "eager" : "lazy"}
              draggable={false}
              className="object-cover"
            />
          </button>
        ))}
        {compact && count > 1 ? <div aria-hidden="true" className="w-px shrink-0" /> : null}
      </div>

      {count > 1 ? (
        <>
          <span aria-hidden="true" className={`pointer-events-none absolute top-3 ${edgeOffset} rounded-full bg-ink/75 px-3 py-1 font-mono text-[0.75rem] text-fog tabular-nums backdrop-blur`}>
            {Math.min(current + 1, count)} / {count}
          </span>
          {badgeLabel ? (
            <button
              type="button"
              onClick={() => onOpen(current)}
              className={`absolute bottom-3 ${rightOffset} inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-fog/95 px-3.5 py-1.5 text-[0.8rem] font-semibold text-ink shadow-sm backdrop-blur`}
            >
              <GridIcon />
              {badgeLabel}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

type LightboxProps = {
  photos: GalleryPhoto[];
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  index: number;
  setIndex: (i: number) => void;
};

export function Lightbox({ photos, title, open, onOpenChange, index, setIndex }: LightboxProps) {
  const count = photos.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef(false);
  const wheelLockRef = useRef(0);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });

  // Phone Back closes the photos (one press), instead of leaving the page.
  useBackToClose(open, () => onOpenChange(false));

  const scrollToSlide = useCallback(
    (target: number, instant = false) => {
      const next = ((target % count) + count) % count;
      setIndex(next);
      const el = trackRef.current;
      if (!el) return;
      const reduced = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ left: next * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
    },
    [count, setIndex],
  );

  const go = useCallback((step: number) => scrollToSlide(indexRef.current + step), [scrollToSlide]);

  // Jump immediately to the tapped photo when opening without playing a scroll animation from slide 0.
  useEffect(() => {
    if (!open) {
      readyRef.current = false;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const el = trackRef.current;
      if (el) el.scrollLeft = indexRef.current * el.clientWidth;
      readyRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Keep slide alignment on viewport resize.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const el = trackRef.current;
      if (el) el.scrollLeft = indexRef.current * el.clientWidth;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  // Keep active thumbnail centered in the bottom strip.
  useEffect(() => {
    if (!open) return;
    // Only the strip slides (scrollIntoView could also move the page behind the viewer).
    const strip = thumbsRef.current;
    const btn = strip?.children[index] as HTMLElement | undefined;
    if (strip && btn) {
      const box = strip.getBoundingClientRect();
      const item = btn.getBoundingClientRect();
      strip.scrollTo({ left: Math.max(0, strip.scrollLeft + item.left - box.left - (box.width - item.width) / 2), behavior: "smooth" });
    }
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  const onScroll = () => {
    if (!readyRef.current) return;
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (next !== indexRef.current) setIndex(next);
  };

  // Mouse wheel (vertical or horizontal) steps smoothly on desktop.
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(e.deltaY) > 12) {
      e.preventDefault();
      const now = Date.now();
      if (now - wheelLockRef.current < 260) return;
      wheelLockRef.current = now;
      go(e.deltaY > 0 ? 1 : -1);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || count <= 1) return;
    const el = trackRef.current;
    if (!el) return;
    drag.current = { active: true, moved: false, startX: e.clientX, startScroll: el.scrollLeft };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    const state = drag.current;
    if (!el || !state.active) return;
    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      state.moved = true;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = "true";
    }
    if (state.moved) el.scrollLeft = state.startScroll - dx;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el || !drag.current.active) return;
    drag.current.active = false;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    delete el.dataset.dragging;
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-river-deep/95 backdrop-blur-sm motion-safe:animate-[fade-in_0.3s_var(--ease-out-expo)]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[81] flex flex-col text-fog focus:outline-none"
        >
          <div className="wrap flex items-center justify-between gap-4 py-4">
            <Dialog.Title className="min-w-0 truncate font-display text-[1rem] font-medium">{title}</Dialog.Title>
            <div className="flex items-center gap-4">
              <span className="font-mono text-[0.8rem] whitespace-nowrap text-fog/70 tabular-nums" aria-live="polite">
                {index + 1} / {count}
              </span>
              <Dialog.Close aria-label="Close photos" className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 text-xl transition-colors hover:bg-fog hover:text-ink">
                <CrossIcon />
              </Dialog.Close>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <div
              ref={trackRef}
              onScroll={onScroll}
              onWheel={onWheel}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDragStart={(e) => e.preventDefault()}
              className="scrollbar-none flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain select-none data-dragging:snap-none data-dragging:cursor-grabbing md:cursor-grab"
            >
              {photos.map((photo, i) => {
                const dist = Math.min(Math.abs(i - index), count - Math.abs(i - index));
                return (
                  <LightboxSlide
                    key={`${photo.src}-${i}`}
                    photo={photo}
                    title={title}
                    eager={dist <= 2}
                  />
                );
              })}
            </div>

            {count > 1 ? (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => go(-1)}
                  className="absolute top-1/2 left-3 z-10 hidden size-10 -translate-y-1/2 cursor-pointer md:grid place-items-center rounded-full border border-white/20 bg-ink/60 text-lg backdrop-blur-sm transition-colors hover:bg-fog hover:text-ink sm:left-(--gutter-x) sm:size-12 sm:text-xl"
                >
                  <ArrowLeftIcon />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => go(1)}
                  className="absolute top-1/2 right-3 z-10 hidden size-10 -translate-y-1/2 cursor-pointer md:grid place-items-center rounded-full border border-white/20 bg-ink/60 text-lg backdrop-blur-sm transition-colors hover:bg-fog hover:text-ink sm:right-(--gutter-x) sm:size-12 sm:text-xl"
                >
                  <ArrowRightIcon />
                </button>
              </>
            ) : null}
          </div>

          {/* Thumbnail strip: mx-auto centers short strips while keeping long strips scrollable from the first item. */}
          {count > 1 ? (
            <div className="scrollbar-none flex overflow-x-auto px-(--gutter-x) pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div ref={thumbsRef} className="mx-auto flex gap-2">
                {photos.map((p, i) => (
                  <button
                    key={`${p.src}-${i}`}
                    type="button"
                    onClick={() => scrollToSlide(i)}
                    aria-label={`Show photo ${i + 1}`}
                    aria-current={i === index || undefined}
                    className="relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg opacity-50 transition-opacity aria-[current]:opacity-100 aria-[current]:ring-2 aria-[current]:ring-mandarin hover:opacity-90"
                  >
                    <Image src={p.src} alt="" fill sizes="96px" loading="eager" className="object-cover" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function LightboxSlide({ photo, title, eager }: { photo: GalleryPhoto; title: string; eager: boolean }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <figure className="flex h-full w-full shrink-0 snap-center snap-always flex-col items-center justify-center gap-3 pb-4 sm:px-16">
      <div className="relative h-full w-full max-h-[58dvh] sm:max-h-[64dvh] sm:max-w-[78vw] lg:max-h-[68dvh] lg:max-w-[min(56rem,72vw)]">
        {!loaded ? (
          <Image
            src={photo.src}
            alt=""
            fill
            sizes="96px"
            loading="eager"
            placeholder="empty"
            aria-hidden="true"
            draggable={false}
            className="object-contain opacity-75 blur-md"
          />
        ) : null}
        <Image
          src={photo.src}
          alt={photo.alt}
          altFallback={title}
          fill
          sizes="(min-width: 1024px) 900px, (min-width: 640px) 78vw, 100vw"
          loading={eager ? "eager" : "lazy"}
          placeholder="empty"
          draggable={false}
          onLoad={() => setLoaded(true)}
          className={`object-contain transition-[opacity,filter] duration-500 ease-out-expo ${loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm"}`}
        />
      </div>
      {photo.alt ? <figcaption className="px-4 text-center text-[0.9rem] text-fog/70">{photo.alt}</figcaption> : null}
    </figure>
  );
}
