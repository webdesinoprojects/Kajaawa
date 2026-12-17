"use client";

/**
 * Reviews: the typed overall score (the one rating shown everywhere), the typed
 * per-aspect bars, and the list, newest first. Nothing here is counted from the list,
 * so the numbers never disagree with the hero and the cards. One tidy stacked list on every screen: the first few, then "Show more"
 * adds the next ones right under the last one shown (the page doesn't jump).
 */
import { glideBackTo } from "@/motion/glide-back";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Experience } from "@/content/experiences/schema";
import { formatMonthYear, plural } from "../format";
import { ClampedText } from "@/ui/clamped-text";
import { RatingStars } from "./rating-stars";
import { siteConfig } from "@/config/site";

const PAGE = 3;

/** After "Show fewer": back to the top of the reviews section if it has scrolled out of view. */
function backToTop(list: HTMLElement | null) {
  const section = list?.closest("section");
  if (section) glideBackTo(section);
}

/** `rating` is left out where there is no typed score (cab pages and taxi packages, 17 Dec 2026): then only the list shows. */
export function ExperienceReviews({ rating, reviews }: { rating?: Experience["rating"]; reviews: Experience["reviews"] }) {
  const [shown, setShown] = useState(PAGE);
  // "Show more" must not send the reader back to the first review (client note): the new
  // reviews start right under the last one shown, and the first new one is focused (no scroll).
  const listRef = useRef<HTMLUListElement>(null);
  const firstNew = useRef(-1);
  const folded = useRef(false);
  useEffect(() => {
    // Runs once React has drawn the shorter list, so the page has its new height.
    if (folded.current) {
      folded.current = false;
      backToTop(listRef.current);
      return;
    }
    if (firstNew.current < 0) return;
    const el = listRef.current?.children[firstNew.current] as HTMLElement | undefined;
    firstNew.current = -1;
    if (!el) return;
    el.focus({ preventScroll: true });
  }, [shown]);
  const sorted = useMemo(() => [...reviews].sort((a, b) => b.date.localeCompare(a.date)), [reviews]);
  // "Show fewer": back to the first few; if the list's top has scrolled out of view, glide back to it (like "Read less").
  const showFewer = () => {
    folded.current = true;
    setShown(PAGE);
  };
  const button = "w-full cursor-pointer rounded-full border border-ink/25 px-6 py-3 font-display font-medium transition-colors hover:bg-ink hover:text-fog active:scale-[0.98] md:w-auto";

  if (!reviews.length && !rating?.count) return null;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-32 md:scroll-mt-36 flex flex-col gap-10">
      <h2 id="reviews-title" data-motion="lines" className="font-display text-title font-bold tracking-[-0.03em]">
        What travellers say
      </h2>

      <div className="grid gap-10">
        {rating ? (
        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex items-end gap-4">
            <span className="font-display text-[clamp(3.5rem,7vw,5.5rem)] leading-[0.85] font-bold tracking-[-0.04em] tabular-nums">{rating.average.toFixed(1)}</span>
            <span className="flex flex-col gap-1.5 pb-1">
              <RatingStars value={rating.average} className="text-[1.1rem]" />
              <span className="text-[0.9rem] text-moss">{plural(rating.count, "rating", "ratings")}</span>
            </span>
          </div>

          {rating.breakdown.length ? (
            <dl className="flex flex-col gap-3">
              {rating.breakdown.map((b) => (
                <div key={b.label} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-[0.9rem]">
                    <dt>{b.label}</dt>
                    <dd className="font-mono tabular-nums">{b.score.toFixed(1)}</dd>
                  </div>
                  <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-ink/10">
                    <div className="h-full rounded-full bg-river" style={{ width: `${(b.score / 5) * 100}%` }} />
                  </div>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        ) : null}

        <div className="flex min-w-0 flex-col gap-6">
          <ul
            ref={listRef}
            className="flex flex-col gap-3 md:gap-0"
          >
            {sorted.map((r, i) => (
              <li
                key={`${r.name}-${r.date}`}
                tabIndex={-1}
                className={`flex w-full flex-col gap-3 rounded-xl bg-cloud p-4 md:rounded-none md:border-t md:border-ink/10 md:bg-transparent md:px-0 md:py-6 md:first:border-t-0 md:first:pt-0 focus:outline-none ${i >= shown ? "hidden" : ""}`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-river font-display font-semibold text-jade">
                      {r.name.charAt(0)}
                    </span>
                    <span className="flex flex-col">
                      <span className="font-semibold">{r.name}</span>
                      <span className="text-[0.8rem] text-moss">
                        {r.country ? `${r.country} · ` : ""}
                        {formatMonthYear(r.date)}
                      </span>
                    </span>
                  </div>
                  <span className="flex items-center gap-2">
                    <RatingStars value={r.rating} className="text-[0.85rem]" />
                    <span className="sr-only">{r.rating} out of 5</span>
                  </span>
                </div>
                {r.packageName ? <span className="label text-moss">{r.packageName}</span> : null}
                <ClampedText text={r.text} className="max-w-[68ch] leading-relaxed" />
                {/* Kajaawa's answer (Admin → Reviews), set off under the review (shown since 15 Dec 2026). */}
                {r.reply?.text ? (
                  <div className="ml-4 flex max-w-[64ch] flex-col gap-1.5 border-l-2 border-river/30 pl-4 md:ml-6">
                    <span className="text-[0.8rem] text-moss">
                      <span className="font-semibold text-ink">Reply from {siteConfig.name}</span>
                      {r.reply.date ? ` · ${formatMonthYear(r.reply.date)}` : ""}
                    </span>
                    <ClampedText text={r.reply.text} className="text-[0.95rem] leading-relaxed text-moss" />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>

          {sorted.length > shown || shown > PAGE ? (
            <div className="flex flex-col gap-3 md:flex-row">
              {sorted.length > shown ? (
                <button
                  type="button"
                  onClick={() => {
                    firstNew.current = shown;
                    setShown((n) => n + PAGE);
                  }}
                  className={button}
                >
                  Show more reviews ({sorted.length - shown})
                </button>
              ) : null}
              {shown > PAGE ? (
                <button type="button" onClick={showFewer} className={button}>
                  Show fewer reviews
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
