"use client";

/**
 * Package itinerary: a day switcher (when there is more than one day) and a
 * vertical trail of stops — time, a glyph per stop type, details and a small photo.
 * Kept compact (client: itinerary was too big): the photo is a thumbnail beside the text.
 * Under a day's stops, "Attractions on this day": the attractions it picks (Admin, 16 Dec 2026)
 * as plain labels (not links, client request 19 Dec 2026); those without a live page are left out.
 * They stay on one row that scrolls sideways (client request, 29 Dec 2026).
 * Phones: the day switcher stays under the section bar while the itinerary is on screen, and a
 * new day opens at its start (client request, 29 Dec 2026).
 */
import * as Tabs from "@radix-ui/react-tabs";
import { glideBackTo } from "@/motion/glide-back";
import { useCallback, useEffect, useRef, useState } from "react";
import { BlurImage as Image } from "@/ui/blur-image";
import { ScrollRow } from "@/ui/scroll-row";
import type { DayAttraction } from "@/features/attractions/day-attraction.types";
import type { ItineraryDay, ItineraryStop } from "@/content/experiences/schema";
import { ArrowLeftIcon, ArrowRightIcon, BedIcon, CarIcon, CupIcon, FlagIcon, PinIcon } from "@/ui/icons";

export function ItineraryTimeline({ days, attractions = {} }: { days: ItineraryDay[]; attractions?: Record<string, DayAttraction> }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ overflow: false, atStart: true, atEnd: false });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setScroll({ overflow: max > 4, atStart: el.scrollLeft <= 2, atEnd: el.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [days, measure]);

  if (days.length === 1 && days[0]) return <DayTrail day={days[0]} attractions={attractions} />;

  const scrollBehavior = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  // Slide only the day strip horizontally when switching days so the next days peek into view
  // on narrow screens without triggering vertical page scroll.
  const centerDay = (value: string) => {
    const list = listRef.current;
    const trigger = list?.querySelector<HTMLElement>(`[data-day="${value}"]`);
    if (!list || !trigger) return;
    const listRect = list.getBoundingClientRect();
    const triggerRect = trigger.getBoundingClientRect();
    const left = list.scrollLeft + (triggerRect.left - listRect.left) - (list.clientWidth - triggerRect.width) / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: scrollBehavior() });
  };

  const changeDay = (value: string) => {
    centerDay(value);
    // Read down a day, then picked another in the stuck switcher: back up to the new day's start.
    if (rootRef.current) glideBackTo(rootRef.current);
  };

  const stepList = (direction: 1 | -1) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * list.clientWidth * 0.75, behavior: scrollBehavior() });
  };

  return (
    <Tabs.Root ref={rootRef} defaultValue="0" onValueChange={changeDay} className="flex scroll-mt-(--days-top) flex-col gap-5 [--days-top:calc(var(--header-h)+3.2rem+env(safe-area-inset-top,0px))] md:scroll-mt-36">
      {/* A direct child of the whole itinerary, so on phones it sticks until the last stop has gone. */}
      <Tabs.List
        ref={listRef}
        onScroll={measure}
        aria-label="Itinerary days"
        className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 max-md:sticky max-md:top-(--days-top) max-md:z-20 max-md:-mx-5 max-md:-my-2 max-md:bg-fog max-md:px-5 max-md:py-2"
      >
        {days.map((day, i) => (
          <Tabs.Trigger
            key={i}
            value={String(i)}
            data-day={String(i)}
            className="flex shrink-0 flex-col items-start gap-0.5 rounded-xl border border-ink/15 px-3.5 py-2 text-left transition-colors hover:border-ink data-[state=active]:border-ink data-[state=active]:bg-ink data-[state=active]:text-fog"
          >
            <span className="label opacity-70">Day {String(i + 1).padStart(2, "0")}</span>
            <span className="max-w-[16rem] truncate text-[0.9rem] font-medium">{day.title}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {scroll.overflow ? (
        <div className="-mt-3 flex items-center justify-between gap-3">
          <span className="font-mono text-[0.72rem] tracking-wide text-moss uppercase">
            {days.length} days
          </span>
          <span className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous days"
              disabled={scroll.atStart}
              onClick={() => stepList(-1)}
              className="grid size-7 cursor-pointer place-items-center rounded-full border border-ink/15 text-xs text-ink transition-colors hover:border-ink disabled:cursor-default disabled:opacity-25"
            >
              <ArrowLeftIcon />
            </button>
            <button
              type="button"
              aria-label="More days"
              disabled={scroll.atEnd}
              onClick={() => stepList(1)}
              className="grid size-7 cursor-pointer place-items-center rounded-full border border-ink/15 text-xs text-ink transition-colors hover:border-ink disabled:cursor-default disabled:opacity-25"
            >
              <ArrowRightIcon />
            </button>
          </span>
        </div>
      ) : null}
      {days.map((day, i) => (
        <Tabs.Content key={i} value={String(i)} className="focus-visible:outline-offset-8 motion-safe:data-[state=active]:animate-[fade-in_0.4s_var(--ease-out-expo)]">
          <DayTrail day={day} attractions={attractions} />
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

function DayTrail({ day, attractions }: { day: ItineraryDay; attractions: Record<string, DayAttraction> }) {
  const visits = day.attractions.flatMap((slug) => (attractions[slug] ? [{ slug, ...attractions[slug] }] : []));
  return (
    <div className="flex flex-col gap-4">
      <h4 className="font-display text-[1.1rem] font-semibold tracking-[-0.01em]">{day.title}</h4>
      <ol className="relative flex flex-col">
        {day.stops.map((stop, i) => (
          <Stop key={`${stop.title}-${i}`} stop={stop} last={i === day.stops.length - 1} />
        ))}
      </ol>
      {visits.length ? (
        <div className="flex min-w-0 flex-col gap-2.5 border-t border-ink/10 pt-4">
          <p className="text-[0.85rem] font-semibold">Attractions on this day</p>
          <ScrollRow label="Attractions on this day" count={visits.length}>
            {visits.map((a) => (
              <li key={a.slug}>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-river/25 bg-river/6 py-1.5 pr-3.5 pl-3 text-[0.875rem] font-medium text-river-deep">
                  <PinIcon className="text-[0.85rem]" />
                  {a.name}
                </span>
              </li>
            ))}
          </ScrollRow>
        </div>
      ) : null}
    </div>
  );
}

function Stop({ stop, last }: { stop: ItineraryStop; last: boolean }) {
  const muted = stop.kind === "transfer" || stop.kind === "meal" || stop.kind === "stay";
  return (
    <li className="grid grid-cols-[3.25rem_1.75rem_1fr] gap-x-3">
      <span className="pt-0.5 font-mono text-[0.78rem] text-moss tabular-nums">{stop.time ?? ""}</span>

      <span className="relative flex justify-center">
        {/* The trail line: dashed for travel time between stops. */}
        {!last ? <span aria-hidden="true" className="absolute top-6 bottom-0 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-ink/25" /> : null}
        <Node kind={stop.kind} />
      </span>

      <div className={`flex min-w-0 items-start gap-3 ${last ? "pb-0" : "pb-5"}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className={`text-[0.95rem] leading-snug ${muted ? "text-moss" : "font-semibold"}`}>{stop.title}</p>
        {stop.duration || stop.tags.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {stop.duration ? <li className="rounded-full bg-ink/6 px-2.5 py-0.5 font-mono text-[0.72rem] tabular-nums">{stop.duration}</li> : null}
            {stop.tags.map((t) => (
              <li key={t} className="rounded-full border border-ink/12 px-2.5 py-0.5 text-[0.75rem] text-moss">
                {t}
              </li>
            ))}
          </ul>
        ) : null}
        {stop.text ? <p className="max-w-[56ch] text-[0.875rem] leading-relaxed text-moss">{stop.text}</p> : null}
      </div>
        {stop.image ? (
          <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-cloud sm:h-20 sm:w-28">
            <Image src={stop.image.src} alt={stop.image.alt} fill sizes="112px" className="object-cover" />
          </div>
        ) : null}
      </div>
    </li>
  );
}

function Node({ kind }: { kind: ItineraryStop["kind"] }) {
  const base = "relative z-10 grid size-6 place-items-center rounded-full text-[0.8rem]";
  switch (kind) {
    case "start":
      return <span aria-hidden="true" className={`${base} bg-mandarin ring-4 ring-mandarin/20`} />;
    case "end":
      return (
        <span aria-hidden="true" className={`${base} bg-ink text-fog`}>
          <FlagIcon />
        </span>
      );
    case "meal":
      return (
        <span aria-hidden="true" className={`${base} bg-fog text-moss ring-1 ring-ink/15`}>
          <CupIcon />
        </span>
      );
    case "transfer":
      return (
        <span aria-hidden="true" className={`${base} bg-fog text-moss ring-1 ring-ink/15`}>
          <CarIcon />
        </span>
      );
    case "stay":
      return (
        <span aria-hidden="true" className={`${base} bg-river text-jade`}>
          <BedIcon />
        </span>
      );
    default:
      return <span aria-hidden="true" className={`${base} border-2 border-ink bg-fog`} />;
  }
}
