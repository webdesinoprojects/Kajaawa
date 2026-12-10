"use client";

import { useState } from "react";

/**
 * A long paragraph cut to a few lines with "Read more" (tap again for "Show less"), so a
 * list of reviews stays tidy on a phone. Short texts show in full with no button.
 */
export function ClampedText({ text, lines = 4, className = "", buttonClassName = "" }: { text: string; lines?: 3 | 4 | 5; className?: string; buttonClassName?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > lines * 45;
  const clamp = lines === 3 ? "line-clamp-3" : lines === 5 ? "line-clamp-5" : "line-clamp-4";
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p className={`${className} ${long && !open ? clamp : ""}`}>{text}</p>
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`cursor-pointer text-[0.88rem] font-semibold underline decoration-mandarin decoration-2 underline-offset-4 ${buttonClassName}`}
        >
          {open ? "Show less" : "Read more"}
        </button>
      ) : null}
    </div>
  );
}
