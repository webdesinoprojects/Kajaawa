"use client";

import { useEffect, useRef, useState } from "react";
import type { Tour } from "@/content/tours/schema";
import { ClampedText } from "@/ui/clamped-text";
import { StarIcon } from "@/ui/icons";

type Item = NonNullable<Tour["reviews"]>["items"][number];

const STEP = 3;

/** The tour's reviews: the first few, then "Show more" adds the next ones right under the last one shown. */
export function TourReviewList({ items }: { items: Item[] }) {
  const [shown, setShown] = useState(STEP);
  const listRef = useRef<HTMLUListElement>(null);
  const firstNew = useRef(-1);
  useEffect(() => {
    if (firstNew.current < 0) return;
    (listRef.current?.children[firstNew.current] as HTMLElement | undefined)?.focus({ preventScroll: true });
    firstNew.current = -1;
  }, [shown]);
  const left = items.length - shown;

  return (
    <div className="flex flex-col gap-6">
      <ul ref={listRef} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((review, i) => (
          <li
            key={`${review.name}-${i}`}
            tabIndex={-1}
            className={`flex flex-col gap-4 rounded-tl-[1.75rem] rounded-br-[1.75rem] bg-cloud p-5 focus:outline-none md:p-6 ${i >= shown ? "hidden" : ""}`}
          >
            <div className="flex items-center gap-3">
              {/* Initial instead of the reviewer's personal photo. */}
              <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-river font-display text-lg font-semibold text-jade">
                {review.name.charAt(0)}
              </span>
              <div className="flex flex-col">
                <span className="font-display font-semibold">{review.name}</span>
                <span className="flex gap-0.5 text-[0.85rem] text-mandarin" role="img" aria-label={`${review.rating} out of 5 stars`}>
                  {Array.from({ length: review.rating }, (_, n) => (
                    <StarIcon key={n} />
                  ))}
                </span>
              </div>
            </div>
            <ClampedText text={review.text} className="text-[0.98rem] leading-relaxed text-moss" />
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
          className="w-full cursor-pointer rounded-full border border-ink/25 px-6 py-3 font-display font-medium transition-colors hover:bg-ink hover:text-fog active:scale-[0.98] sm:w-auto sm:self-center"
        >
          Show more reviews ({left})
        </button>
      ) : null}
    </div>
  );
}
