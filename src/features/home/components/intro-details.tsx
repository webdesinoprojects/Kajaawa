"use client";

import { useState } from "react";
import { ChevronDownIcon } from "@/ui/icons";

/**
 * The intro's longer paragraphs. Phones show the first one and a "Read more"
 * button; the rest stay in the page (for search engines) and open in place.
 * Tablet up shows them all.
 */
export function IntroDetails({ paragraphs, labels }: { paragraphs: string[]; /** The button's two texts (Admin → Home page). */ labels: { more: string; less: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-6 md:col-span-8">
      <div id="intro-more" className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
        {paragraphs.map((paragraph, i) => (
          <p key={paragraph} className={`max-w-[36ch] text-[1.0625rem] leading-relaxed text-moss ${i > 0 && !open ? "max-sm:hidden" : ""}`}>
            {paragraph}
          </p>
        ))}
      </div>
      {paragraphs.length > 1 ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="intro-more"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start font-display text-[0.95rem] font-semibold text-river underline decoration-river/30 underline-offset-4 sm:hidden"
        >
          {open ? labels.less : labels.more}
          <ChevronDownIcon className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      ) : null}
    </div>
  );
}
