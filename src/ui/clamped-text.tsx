"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A long paragraph cut to a few lines with "Read more" (tap again for "Show less"), so a
 * list of reviews stays tidy on a phone. The button shows only while the lines really hide some
 * text at this screen width (measured, not guessed from the text's length: 24 Dec 2026).
 */
export function ClampedText({ text, lines = 4, className = "", buttonClassName = "" }: { text: string; lines?: 3 | 4 | 5; className?: string; buttonClassName?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const check = () => {
      // Not on screen yet (a review behind "Show more reviews"): measured once it is.
      if (!live || !el.clientHeight) return;
      // The full text's height against the cut's, so it is right both open and closed.
      const line = parseFloat(getComputedStyle(el).lineHeight) || el.clientHeight / lines;
      setLong(el.scrollHeight > line * lines + line / 2);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    // The site's font can wrap the text differently from the one shown while it loads.
    void document.fonts?.ready.then(check);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [text, lines]);
  const clamp = lines === 3 ? "line-clamp-3" : lines === 5 ? "line-clamp-5" : "line-clamp-4";
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p ref={ref} className={`${className} ${open ? "" : clamp}`}>{text}</p>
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
