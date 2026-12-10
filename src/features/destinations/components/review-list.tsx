"use client";

/**
 * The destination's reviews in the dark band: the newest few, then "View more"
 * loads the next ones in place (no separate page), right under the last one shown.
 * Phones: one tidy stacked list; tablet up: two columns.
 */
import { useEffect, useRef, useState } from "react";
import type { Destination } from "@/content/destinations/schema";
import { formatMonthYear } from "@/features/experiences/format";
import { ClampedText } from "@/ui/clamped-text";
import { RatingStars } from "@/features/experiences/components/rating-stars";

type Review = Destination["reviews"][number];

const STEP = 3;

export function ReviewList({ reviews }: { reviews: Review[] }) {
  const [shown, setShown] = useState(STEP);
  // The first review added by "View more" gets the focus (no scroll: it starts right under the last one).
  const listRef = useRef<HTMLUListElement>(null);
  const firstNew = useRef(-1);
  useEffect(() => {
    if (firstNew.current < 0) return;
    (listRef.current?.children[firstNew.current] as HTMLElement | undefined)?.focus({ preventScroll: true });
    firstNew.current = -1;
  }, [shown]);
  const visible = reviews.slice(0, shown);
  const left = reviews.length - visible.length;

  return (
    <div className="flex min-w-0 flex-col gap-8 lg:col-span-8">
      <ul ref={listRef} className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4">
        {visible.map((r) => (
          <li key={`${r.name}-${r.date}`} tabIndex={-1} className="flex w-full flex-col gap-4 rounded-xl bg-white/[0.06] p-5 focus:outline-none motion-safe:animate-[fade-in_0.4s_var(--ease-out-expo)] md:p-6">
            <span className="flex items-center justify-between gap-3">
              <RatingStars value={r.rating} className="text-[0.95rem] [&>span:first-child]:text-fog/20 [&>span:last-child]:text-jade" />
              <span className="sr-only">{r.rating} out of 5</span>
              <span className="font-mono text-[0.72rem] text-fog/50">{formatMonthYear(r.date)}</span>
            </span>
            <div className="flex-1">
              <ClampedText text={`“${r.text}”`} className="leading-relaxed text-fog/90" buttonClassName="text-jade" />
            </div>
            <span className="flex flex-col gap-0.5 border-t border-white/10 pt-4">
              <span className="font-medium">
                {r.name} <span className="font-normal text-fog/50">· {r.from}</span>
              </span>
              <span className="truncate text-[0.82rem] text-jade">{r.tour}</span>
            </span>
          </li>
        ))}
      </ul>
      {left > 0 ? (
        <button
          type="button"
          onClick={() => {
            firstNew.current = shown;
            setShown((n) => n + STEP);
          }}
          className="w-full cursor-pointer rounded-full border border-fog/30 px-7 py-3 font-display font-semibold text-fog transition-colors hover:bg-jade hover:text-river-deep active:scale-[0.98] sm:w-auto sm:self-center"
        >
          View more reviews ({left})
        </button>
      ) : null}
    </div>
  );
}
