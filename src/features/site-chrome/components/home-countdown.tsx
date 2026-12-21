"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Seconds before a visitor on the "Page not found" page is taken home (client request, 21 Dec 2026). */
const SECONDS = 5;

/**
 * "Taking you to the home page in 5…": counts down, then opens the home page. "Stay on this page"
 * stops it, for a visitor who wants to check the address they typed.
 */
export function HomeCountdown() {
  const router = useRouter();
  const [left, setLeft] = useState(SECONDS);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (stopped) return;
    if (left <= 0) {
      router.replace("/");
      return;
    }
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [left, stopped, router]);

  if (stopped) return <p className="text-[0.95rem] text-moss">You&rsquo;re staying here. Use the button above whenever you&rsquo;re ready.</p>;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.95rem] text-moss">
      <p aria-live="polite">
        Taking you to the home page in <span className="font-semibold text-ink tabular-nums">{Math.max(left, 0)}</span>…
      </p>
      <button type="button" onClick={() => setStopped(true)} className="cursor-pointer font-semibold text-ink underline decoration-mandarin decoration-2 underline-offset-4">
        Stay on this page
      </button>
      {/* A thin bar that empties over the countdown. */}
      <span aria-hidden="true" className="relative block h-1 w-full max-w-xs overflow-hidden rounded-full bg-ink/10">
        <span className="home-countdown-bar absolute inset-y-0 left-0 rounded-full bg-mandarin" style={{ animationDuration: `${SECONDS}s` }} />
      </span>
    </div>
  );
}
