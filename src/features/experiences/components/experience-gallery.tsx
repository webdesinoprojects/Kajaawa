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
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-3 grid-rows-2";
  return "grid-cols-4 grid-rows-2";
}

function mosaicTileClass(index: number, count: number): string {
  if (count <= 1) return "";
  if (count === 2) return "";
  if (count === 3) return index === 0 ? "col-span-2 row-span-2" : "";
  if (count === 4) return index === 0 ? "col-span-2 row-span-2" : index === 1 ? "row-span-2" : "";
  return index === 0 ? "col-span-2 row-span-2" : "";
}

/** The photos' height on tablet up; they shrink to what the title leaves in a page top with a `max-h` (the first screen, above the floating buttons). */
export const MOSAIC_HEIGHT = "md:h-[clamp(20rem,30vw,36rem)] md:min-h-[12rem] md:shrink";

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
    <section aria-label="Photos" className={`pt-5 ${compact ? "" : `md:flex md:flex-col ${MOSAIC_HEIGHT}`}`}>
      <GalleryMobileRail photos={photos} onOpen={show} compact={compact} />

      {compact ? (
        <div className="wrap hidden md:block">
          <div className="grid grid-cols-4 gap-2">
            {photos.slice(0, 4).map((p, i) => (
              <button key={`${p.src}-${i}`} type="button" onClick={() => show(i)} className={`${TILE} aspect-[4/3] max-h-[max(10rem,calc(100svh-19rem))] rounded-xl`} aria-label={`Open photo ${i + 1}: ${p.alt}`}>
                <Image src={p.src} alt="" fill fetchPriority={i === 0 ? "high" : "auto"} sizes="(min-width: 1440px) 340px, 24vw" className={IMG} />
                {i === 3 && photos.length > 4 ? (
                  <span className="absolute inset-0 grid place-items-center bg-ink/45 font-display text-[1.1rem] font-semibold text-fog">+{photos.length - 4} photos</span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="wrap hidden min-h-0 flex-1 md:flex md:flex-col">
          <div className={`relative grid min-h-0 flex-1 gap-1 overflow-hidden rounded-xl ${mosaicGridClass(count)}`}>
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
            className={`relative aspect-[4/3] shrink-0 ${compact ? "w-[62%] rounded-xl" : "w-full snap-always sm:max-h-[max(14rem,calc(100svh-27rem))]"} cursor-pointer snap-start overflow-hidden bg-cloud`}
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

/** One slide's exact width. Phones have part-pixel widths; `clientWidth` rounds them, which adds up over the slides. */
const slideWidth = (track: HTMLElement) => track.getBoundingClientRect().width;
/** How long the slides must be still before they count as arrived (scrollend isn't in every browser). */
const SETTLE_MS = 90;
/** A slide that hasn't arrived by then (a busy page) is put in place. */
const SLIDE_LIMIT_MS = 1200;

/**
 * The full-screen viewer of every gallery. It goes round without running back: a copy of the
 * last photo sits before the first, and of the first after the last, so Next on the last photo
 * slides on to the copy, and the real first photo then takes its place unseen (24 Dec 2026).
 * Slide positions are therefore the photo's index + `lead`.
 */
export function Lightbox({ photos, title, open, onOpenChange, index, setIndex }: LightboxProps) {
  const count = photos.length;
  const lead = count > 1 ? 1 : 0;
  const slides = count > 1 ? [photos[count - 1]!, ...photos, photos[0]!] : photos;
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef(false);
  const wheelLockRef = useRef(0);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });
  /** The position a button, key or thumbnail is sliding to. Until it arrives, passing slides don't change the photo number. */
  const slidingRef = useRef<{ to: number; since: number } | null>(null);
  const settleTimer = useRef(0);

  // Phone Back closes the photos (one press), instead of leaving the page.
  useBackToClose(open, () => onOpenChange(false));

  const photoAt = useCallback((position: number) => (((position - lead) % count) + count) % count, [count, lead]);

  const choose = useCallback(
    (next: number) => {
      if (next === indexRef.current) return;
      indexRef.current = next;
      setIndex(next);
    },
    [setIndex],
  );

  const stopSliding = useCallback(() => {
    slidingRef.current = null;
    if (trackRef.current) delete trackRef.current.dataset.sliding;
  }, []);

  /** Once the slides are still: a copy at either end is swapped for the real photo, at the same spot on screen. */
  const settleSoon = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    const settle = () => {
      const el = trackRef.current;
      if (!el || slideWidth(el) === 0 || drag.current.active) return;
      const width = slideWidth(el);
      const sliding = slidingRef.current;
      if (sliding && Math.abs(el.scrollLeft - sliding.to * width) > 2) {
        if (performance.now() - sliding.since < SLIDE_LIMIT_MS) {
          settleTimer.current = window.setTimeout(settle, SETTLE_MS);
          return;
        }
        el.scrollLeft = sliding.to * width;
      }
      const position = Math.round(el.scrollLeft / width);
      const real = photoAt(position) + lead;
      // Only a slide that is exactly in place (not one held halfway by a finger).
      if (real !== position && Math.abs(el.scrollLeft - position * width) <= 2) el.scrollLeft = real * width;
      stopSliding();
      choose(real - lead);
    };
    settleTimer.current = window.setTimeout(settle, SETTLE_MS);
  }, [choose, lead, photoAt, stopSliding]);
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  const slideTo = useCallback(
    (position: number, instant = false) => {
      choose(photoAt(position));
      const el = trackRef.current;
      if (!el) return;
      const smooth = !instant && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Snapping is off while sliding, so a press halfway through carries on from there.
      slidingRef.current = { to: position, since: performance.now() };
      el.dataset.sliding = "true";
      el.scrollTo({ left: position * slideWidth(el), behavior: smooth ? "smooth" : "instant" });
      settleSoon();
    },
    [choose, photoAt, settleSoon],
  );

  /** One photo on or back, round the ends. */
  const go = useCallback(
    (step: 1 | -1) => {
      const el = trackRef.current;
      if (!el || count <= 1) return;
      let from = slidingRef.current?.to ?? indexRef.current + lead;
      const real = photoAt(from) + lead;
      if (real !== from) {
        // Still sliding on to a copy: carry on from the same spot beside the real photo.
        el.dataset.sliding = "true";
        el.scrollTo({ left: el.scrollLeft + (real - from) * slideWidth(el), behavior: "instant" });
        from = real;
      }
      slideTo(from + step);
    },
    [count, lead, photoAt, slideTo],
  );

  /** A thumbnail: the next or previous photo slides in, a farther one shows at once (no run through those between). */
  const showPhoto = (i: number) => {
    const ahead = (((i - indexRef.current) % count) + count) % count;
    if (ahead === 0) return;
    if (ahead === 1) go(1);
    else if (ahead === count - 1) go(-1);
    else slideTo(i + lead, true);
  };

  /** Centres the current thumbnail. Only the strip slides (scrollIntoView could also move the page behind the viewer). */
  const centreThumb = useCallback((i: number, behavior: ScrollBehavior) => {
    const strip = thumbsRef.current;
    const thumb = strip?.firstElementChild?.children[i];
    if (!strip || !thumb) return;
    const box = strip.getBoundingClientRect();
    const item = thumb.getBoundingClientRect();
    strip.scrollTo({ left: strip.scrollLeft + item.left - box.left - (box.width - item.width) / 2, behavior });
  }, []);

  // Jump immediately to the tapped photo when opening without playing a scroll animation from slide 0.
  useEffect(() => {
    if (!open) {
      readyRef.current = false;
      slidingRef.current = null;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const el = trackRef.current;
      if (el) el.scrollLeft = (indexRef.current + lead) * slideWidth(el);
      centreThumb(indexRef.current, "instant");
      readyRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, lead, centreThumb]);

  // Keep slide alignment on viewport resize.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const el = trackRef.current;
      if (el) el.scrollLeft = (indexRef.current + lead) * slideWidth(el);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, lead]);

  // The strip follows the photo: it slides to a neighbour, and jumps for more (such as last to first).
  const shownRef = useRef(index);
  useEffect(() => {
    const moved = Math.abs(index - shownRef.current);
    shownRef.current = index;
    if (open && readyRef.current && moved) centreThumb(index, moved === 1 ? "smooth" : "instant");
  }, [open, index, centreThumb]);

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
    if (!el || slideWidth(el) === 0) return;
    // Swiped or dragged: the photo in view is the current one. Slid by a button: already set.
    if (!slidingRef.current) choose(photoAt(Math.round(el.scrollLeft / slideWidth(el))));
    settleSoon();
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
    // Catching a moving slide stops it there; the drag decides from now on.
    if (slidingRef.current) {
      el.scrollTo({ left: el.scrollLeft, behavior: "instant" });
      stopSliding();
    }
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
    settleSoon();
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
              className="scrollbar-none flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain select-none data-dragging:snap-none data-dragging:cursor-grabbing data-sliding:snap-none md:cursor-grab"
            >
              {slides.map((photo, position) => {
                const i = photoAt(position);
                const dist = Math.min(Math.abs(i - index), count - Math.abs(i - index));
                return (
                  <LightboxSlide
                    key={`${photo.src}-${position}`}
                    photo={photo}
                    title={title}
                    eager={dist <= 2}
                    copy={position !== i + lead}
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
            <div ref={thumbsRef} className="scrollbar-none flex overflow-x-auto px-(--gutter-x) pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto flex gap-2">
                {photos.map((p, i) => (
                  <button
                    key={`${p.src}-${i}`}
                    type="button"
                    onClick={() => showPhoto(i)}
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

/** One photo. Its description is for screen readers only, not shown (client request, 24 Dec 2026). `copy`: the extra one at either end. */
function LightboxSlide({ photo, title, eager, copy }: { photo: GalleryPhoto; title: string; eager: boolean; copy: boolean }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <figure aria-hidden={copy || undefined} className="flex h-full w-full shrink-0 snap-center snap-always flex-col items-center justify-center gap-3 pb-4 sm:px-16">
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
    </figure>
  );
}
