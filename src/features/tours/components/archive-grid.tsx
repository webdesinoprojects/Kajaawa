"use client";

/**
 * "Load More" for the tour listing, /attractions/ and /things-to-do/. Every card is already in the HTML (good for
 * search engines and no-JS visitors see the first batch plus a working list);
 * the button reveals the next batch instantly and moves focus to it.
 */
import { useRef, useState, type ReactNode } from "react";

const TOUR_COLUMNS = "gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3";

export function ArchiveGrid({ cards, perPage, loadMoreLabel, columns = TOUR_COLUMNS }: { cards: ReactNode[]; perPage: number; loadMoreLabel: string; /** The grid's columns and gaps. */ columns?: string }) {
  const [visible, setVisible] = useState(perPage);
  const list = useRef<HTMLUListElement>(null);

  const loadMore = () => {
    const firstNew = visible;
    setVisible((v) => Math.min(v + perPage, cards.length));
    // After the new cards render, send keyboard/screen-reader users to the first one.
    requestAnimationFrame(() => {
      // A card can carry its title twice (one for phones): the one on screen.
      const titles = list.current?.children[firstNew]?.querySelectorAll<HTMLAnchorElement>("h2 a, h3 a") ?? [];
      [...titles].find((a) => a.getClientRects().length)?.focus();
    });
  };

  return (
    <div className="flex flex-col items-center gap-10">
      <ul ref={list} className={`grid w-full ${columns}`}>
        {cards.map((card, i) => (
          <li key={i} hidden={i >= visible} data-motion={i < perPage ? "rise" : undefined} className="min-w-0 motion-safe:animate-[fade-in_0.6s_var(--ease-out-expo)]">
            {card}
          </li>
        ))}
      </ul>

      {visible < cards.length ? (
        <button
          type="button"
          onClick={loadMore}
          className="rounded-full bg-ink px-8 py-3.5 font-display text-[1.05rem] font-semibold text-fog transition-colors hover:bg-river"
        >
          {loadMoreLabel}
        </button>
      ) : null}
    </div>
  );
}
