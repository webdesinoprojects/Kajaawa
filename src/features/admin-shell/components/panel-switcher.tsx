"use client";

/**
 * Buttons that pick which item's fields are edited, the others' kept in the page but hidden:
 * a tour's packages in Itinerary and Stays (18 Dec 2026), a destination's theme pages
 * (19 Dec 2026). The picked item's name stays in view ("Editing the day plan of Deluxe").
 * With one item there are no buttons.
 *
 * Every panel stays in the page, so the error list can still find a field in a hidden one: it
 * sends EDITOR_REVEAL and the switcher opens that panel.
 */
import { useEffect, useRef, useState } from "react";
import { EDITOR_REVEAL } from "./content-editor";

export type SwitcherItem = {
  key: string;
  /** On the button and in "Editing … of <label>". */
  label: string;
  /** A short line under it on the button ("3 days", "57 tours"). */
  note?: string;
};

export function PanelSwitcher({
  items,
  what,
  empty,
  onPick,
  children,
}: {
  items: readonly SwitcherItem[];
  /** "the day plan of", "the page for": in "Editing <what> <label>". */
  what: string;
  /** Shown when there are no items. */
  empty: React.ReactNode;
  /** Told when another item is picked with its button. */
  onPick?: (index: number) => void;
  children: (item: SwitcherItem, index: number) => React.ReactNode;
}) {
  const [picked, setPicked] = useState(0);
  const current = Math.min(picked, Math.max(items.length - 1, 0));

  if (!items.length) return <div className="text-[0.95rem] text-moss sm:col-span-2">{empty}</div>;

  return (
    <div className="flex flex-col gap-5 sm:col-span-2">
      {items.length > 1 ? (
        <div role="tablist" aria-label={what} className="flex flex-wrap gap-2">
          {items.map((item, i) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={i === current}
              onClick={() => {
                setPicked(i);
                onPick?.(i);
              }}
              className="flex cursor-pointer flex-col items-start rounded-xl border border-ink/15 bg-white px-3.5 py-2 text-left transition-colors hover:border-ink/35 aria-selected:border-river aria-selected:bg-river aria-selected:text-white"
            >
              <span className="text-[0.92rem] font-semibold">{item.label}</span>
              {item.note ? <span className="text-[0.78rem] opacity-75">{item.note}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <p className="rounded-lg bg-fog/70 px-3.5 py-2 text-[0.9rem]">
        Editing {what} <strong className="font-semibold">{items[current]!.label}</strong>
        {items.length > 1 ? <span className="text-moss"> · pick another above</span> : null}
      </p>
      {items.map((item, i) => (
        <Panel key={item.key} hidden={i !== current} onReveal={() => setPicked(i)}>
          {children(item, i)}
        </Panel>
      ))}
    </div>
  );
}

/** One item's fields; opens itself when the error list jumps to a field inside it. */
export function Panel({ hidden, onReveal, children }: { hidden: boolean; onReveal: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reveal = useRef(onReveal);
  useEffect(() => {
    reveal.current = onReveal;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const open = () => reveal.current();
    el.addEventListener(EDITOR_REVEAL, open);
    return () => el.removeEventListener(EDITOR_REVEAL, open);
  }, []);
  return (
    <div ref={ref} hidden={hidden} className="grid gap-5 sm:grid-cols-2">
      {children}
    </div>
  );
}
