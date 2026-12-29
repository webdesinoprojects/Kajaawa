"use client";

/**
 * Clamps long text to about `lines` lines with a fade and a "Read more" toggle.
 * `phoneLines` gives phones their own number of lines; the text is then cut from the first paint,
 * so what is under it doesn't jump. Short text that already fits shows no button. The full text is always in the
 * HTML (only visually clamped), so search engines and screen readers get it all.
 * Opening and closing both glide; on "Read less" the page also glides back to the
 * top of the text if it has gone up under the sticky header and tabs, so the reader keeps
 * their place (glideBackTo: the text's scroll margin clears those bars).
 */
import { useEffect, useId, useRef, useState } from "react";
import { glideBackTo } from "@/motion/glide-back";

export function ReadMore({
  children,
  lines = 6,
  phoneLines,
  className = "",
  moreLabel = "Read more",
  lessLabel = "Read less",
}: {
  children: React.ReactNode;
  lines?: number;
  /** Lines on phones (below 768px); the same as `lines` when not given. */
  phoneLines?: number;
  className?: string;
  moreLabel?: string;
  lessLabel?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // null: not measured yet.
  const [overflows, setOverflows] = useState<boolean | null>(null);
  // Max height while animating: a pixel value both ways, "none" once fully open.
  const [height, setHeight] = useState<string | null>(null);
  const done = useRef<number | undefined>(undefined);
  const limit = "calc(var(--rm-lines) * 1lh)";
  /** The cut's height in pixels at this screen width. */
  const cutHeight = (el: HTMLElement) => {
    const style = getComputedStyle(el);
    return (parseFloat(style.lineHeight) || 24) * (parseFloat(style.getPropertyValue("--rm-lines")) || lines);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      const style = getComputedStyle(el);
      const cut = (parseFloat(style.lineHeight) || 24) * (parseFloat(style.getPropertyValue("--rm-lines")) || lines);
      setOverflows(el.scrollHeight > cut + 4);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(done.current);
    };
  }, [lines, phoneLines]);

  const clamped = overflows && !open;
  const beforeMeasure = overflows === null && phoneLines !== undefined;

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    const closed = `${cutHeight(el)}px`;
    const full = `${el.scrollHeight}px`;
    const opening = !open;
    // Pin the start height, wait two frames so the browser has painted it, then move to the end height.
    setOpen(opening);
    setHeight(opening ? closed : full);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setHeight(opening ? full : closed);
      }),
    );
    // After the glide: open drops the cap so text reflows freely; closed goes back to the clamp with its fade.
    window.clearTimeout(done.current);
    done.current = window.setTimeout(() => {
      setHeight(opening ? "none" : null);
      // Once the text has finished folding (the page height is final), so the glide back
      // isn't interrupted by the refreshes the shrinking causes.
      if (!opening) glideBackTo(el);
    }, 560);
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <div
        ref={ref}
        id={id}
        className={`relative scroll-mt-36 overflow-hidden [--rm-lines:var(--rm-phone)] md:[--rm-lines:var(--rm-wide)] transition-[max-height] duration-500 ease-out-expo md:scroll-mt-40 ${className}`}
        style={
          {
            ...({ "--rm-phone": phoneLines ?? lines, "--rm-wide": lines } as React.CSSProperties),
            ...(height !== null
              ? { maxHeight: height }
              : clamped
                ? { maxHeight: limit, maskImage: "linear-gradient(to bottom, #000 55%, transparent)" }
                : beforeMeasure
                  ? { maxHeight: limit }
                  : {}),
          }
        }
      >
        {children}
      </div>
      {overflows ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={toggle}
          className="cursor-pointer font-display text-[0.95rem] font-semibold underline decoration-jade decoration-2 underline-offset-[6px] transition-colors hover:text-mandarin"
        >
          {open ? lessLabel : moreLabel}
        </button>
      ) : null}
    </div>
  );
}
