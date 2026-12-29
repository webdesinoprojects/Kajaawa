"use client";

/**
 * The home page's notification bar (client request, 29 Dec 2026): one thin line above the menu,
 * e.g. "Festive Sale · Save up to 40% on your trip · View offers". Written in Admin → Home page →
 * Notification bar. Several take turns; ✕ closes it until the visitor's next visit (or until its
 * words change). It scrolls away with the page; the menu stays.
 *
 * The page is cached, so the dates are checked in the browser (India time). The small script does
 * that, and the "closed" check, before the first paint, so a closed or ended bar never flashes.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { NoticeColour } from "@/content/settings/schema";
import { businessToday, BUSINESS_TIME_ZONE } from "@/ui/business-date";
import { ArrowRightIcon, CrossIcon } from "@/ui/icons";

export type Notice = { bold: string; text: string; link?: { label: string; href: string }; from: string; until: string };

const TURN_MS = 6000;
const CLOSED_KEY = "kajaawa:notice-closed";
const CLOSED_EVENT = "kajaawa:notice-closed";

const LOOK: Record<NoticeColour, { bar: string; bold: string; shine: string }> = {
  dark: { bar: "bg-[linear-gradient(90deg,var(--color-river-deep),var(--color-river)_50%,var(--color-river-deep))] text-fog", bold: "bg-jade text-river-deep", shine: "via-white/30" },
  green: { bar: "bg-mandarin text-ink", bold: "bg-river-deep text-fog", shine: "via-white/50" },
  mint: { bar: "bg-jade text-ink", bold: "bg-river-deep text-fog", shine: "via-white/75" },
};

const onNow = (n: Notice, today: string) => (!n.from || n.from <= today) && (!n.until || n.until >= today);

const noChange = () => () => {};
const onClosed = (changed: () => void) => {
  window.addEventListener(CLOSED_EVENT, changed);
  return () => window.removeEventListener(CLOSED_EVENT, changed);
};
function closedWords(): string | null {
  try {
    return sessionStorage.getItem(CLOSED_KEY);
  } catch {
    return null; // storage blocked: the bar just can't stay closed
  }
}

/** Hides the bar before it is painted, when it was closed or none of its notifications is on today. */
function firstPaintScript(words: string, notices: readonly Notice[]): string {
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  const dates = notices.map((n) => [n.from, n.until]);
  return `(function(bar){var t=new Intl.DateTimeFormat("en-CA",{timeZone:${json(BUSINESS_TIME_ZONE)},year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),c=null;try{c=sessionStorage.getItem(${json(CLOSED_KEY)})}catch(e){}if(c===${json(words)}||!${json(dates)}.some(function(d){return(!d[0]||d[0]<=t)&&(!d[1]||d[1]>=t)}))bar.hidden=true})(document.currentScript.parentElement)`;
}

export function NoticeBar({ notices, colour }: { notices: readonly Notice[]; colour: NoticeColour }) {
  const words = JSON.stringify(notices);
  // null while the server's HTML is taken over: the browser's date and storage aren't known there.
  const today = useSyncExternalStore(noChange, businessToday, () => null);
  const closed = useSyncExternalStore(onClosed, closedWords, () => null) === words;
  const [turn, setTurn] = useState(0);
  const [paused, setPaused] = useState(false);

  const shown = today === null ? notices : notices.filter((n) => onNow(n, today));
  const count = shown.length;
  const hidden = closed || count === 0;

  useEffect(() => {
    if (count < 2 || paused || hidden) return;
    const timer = setInterval(() => setTurn((n) => n + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [count, paused, hidden]);

  const close = () => {
    try {
      sessionStorage.setItem(CLOSED_KEY, words);
    } catch {
      // Storage blocked: nothing to remember it with.
    }
    window.dispatchEvent(new Event(CLOSED_EVENT));
  };

  const look = LOOK[colour];
  return (
    <section
      id="notice"
      aria-label="Notifications"
      hidden={hidden}
      suppressHydrationWarning
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`relative z-30 pt-[env(safe-area-inset-top,0px)] text-[0.9rem] leading-snug font-medium sm:text-[1.05rem] ${look.bar}`}
    >
      {today === null ? <script dangerouslySetInnerHTML={{ __html: firstPaintScript(words, notices) }} /> : null}
      {/* A light that sweeps across every few seconds, so the bar catches the eye (user, 29 Dec 2026); still for people who ask for less motion. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
        <span className={`absolute inset-y-0 left-0 w-[max(9rem,22%)] bg-linear-to-r from-transparent to-transparent motion-safe:animate-[notice-shine_4.5s_ease-in-out_infinite] ${look.shine}`} />
      </span>
      {/* All of them in one cell: the bar is as tall as the longest, so it never jumps between turns. */}
      <ul className="relative grid min-h-14 items-center px-11 py-2.5 sm:min-h-16 sm:px-16">
        {shown.map((n, i) => (
          <li key={i} className={`col-start-1 row-start-1 text-center text-balance transition-[opacity,visibility] duration-500 motion-reduce:transition-none ${i === turn % count ? "" : "invisible opacity-0"}`}>
            {n.bold ? <strong className={`mr-2 inline-block rounded-full px-3 py-0.5 font-display font-semibold whitespace-nowrap sm:mr-3 ${look.bold}`}>{n.bold}</strong> : null}
            {n.text}
            {n.link ? (
              <>
                {" "}
                <a href={n.link.href} className="group ml-1.5 inline-flex items-center gap-1 font-semibold whitespace-nowrap underline decoration-1 underline-offset-4">
                  {n.link.label}
                  <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
                </a>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      <button type="button" aria-label="Close notifications" onClick={close} className="absolute right-1 bottom-0 grid h-14 w-10 cursor-pointer place-items-center rounded-full text-[0.85rem] opacity-75 transition-opacity hover:opacity-100 sm:right-3 sm:h-16">
        <CrossIcon />
      </button>
    </section>
  );
}
