"use client";

/**
 * "Still missing" on an edit form (client request, 31 Dec 2026): a small label in the action bar,
 * and the list it opens. Each line jumps to its field. It never stops a save by itself.
 */
import { CheckIcon } from "@/ui/icons";
import type { MissingItem } from "../good-to-add";

/** `needed`: publishing asks for it. `add`: only good to have. */
export type Missing = { needed: MissingItem[]; add: MissingItem[]; /** The few things even a draft needs, by name. */ draftNeeds: string[] };

export const STILL_MISSING_ID = "still-missing";

export function MissingButton({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  if (!count) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-medium whitespace-nowrap text-river">
        <CheckIcon className="text-mandarin" /> All filled in
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={STILL_MISSING_ID}
      onClick={onToggle}
      className="inline-flex min-h-8 items-center rounded-full border border-ink/15 bg-white px-3 text-[0.85rem] font-medium whitespace-nowrap text-ink transition-colors hover:border-ink/35"
    >
      {count} still missing
    </button>
  );
}

export function MissingList({ missing, published, where, onJump }: { missing: Missing; published: boolean; /** "Settings › Search engines" */ where: (path: string) => string; onJump: (path: string) => void }) {
  const groups = [
    { title: published ? "Needed on a published page" : "Needed before publishing", items: missing.needed },
    { title: "Good to add", items: missing.add },
  ].filter((g) => g.items.length);
  return (
    <section id={STILL_MISSING_ID} aria-label="Still missing" className="mt-3 max-h-[38dvh] overflow-y-auto overscroll-contain rounded-xl border border-ink/10 bg-white px-4 py-3">
      <p className="text-[0.85rem] text-moss">
        {!published ? (missing.draftNeeds.length ? `To save the draft, only this is needed: ${missing.draftNeeds.join(", ")}.` : "You can save the draft anyway.") : missing.needed.length ? "This page is on the website, so the needed ones must be filled in before you can save." : "These don't stop you from saving."}
      </p>
      <div className={`mt-2 grid gap-x-8 gap-y-4 ${groups.length > 1 ? "md:grid-cols-2" : ""}`}>
        {groups.map((g) => (
          <div key={g.title}>
            <h2 className="text-[0.92rem] font-semibold">
              {g.title} <span className="font-normal text-moss tabular-nums">({g.items.length})</span>
            </h2>
            <ul className={`mt-1 ${groups.length > 1 ? "" : "md:columns-2 md:gap-x-8"}`}>
              {g.items.map((item) => (
                <li key={`${item.path} ${item.label}`} className="break-inside-avoid border-t border-ink/10">
                  <button type="button" onClick={() => onJump(item.path)} className="group w-full py-2 text-left">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-[0.9rem] font-medium underline decoration-ink/25 underline-offset-4 group-hover:decoration-ink">{item.label}</span>
                      <span className="text-[0.78rem] text-moss">{where(item.path)}</span>
                    </span>
                    {item.why ? <span className="mt-0.5 block text-[0.82rem] text-moss">{item.why}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
