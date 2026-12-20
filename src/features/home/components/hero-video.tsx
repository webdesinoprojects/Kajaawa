"use client";

/**
 * The homepage panorama video (tablet and desktop only; phones never download it).
 * Starts after the page has loaded; with "reduce motion" on, the still poster stays.
 */
import { useEffect, useRef } from "react";
import { HOME_FILM_DEFAULTS } from "@/content/settings/schema";

/**
 * `src`/`poster`: the film and its still, from Admin → Home (19 Dec 2026). The standard film
 * also offers its smaller .webm copy first.
 */
export function HeroVideo({ label, src, poster }: { label: string; src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!wide || calm) return;
    video.preload = "auto";
    video.load();
    video.play().catch(() => {
      /* Autoplay blocked (e.g. low-power mode): the poster stays. */
    });
  }, [src]);

  const standard = src === HOME_FILM_DEFAULTS.film;
  return (
    <video
      ref={ref}
      key={src}
      muted
      loop
      playsInline
      preload="none"
      poster={poster}
      aria-label={label}
      className="absolute inset-0 size-full object-cover will-change-transform"
    >
      {standard ? <source src={HOME_FILM_DEFAULTS.webm} type="video/webm" /> : null}
      <source src={src} type={/\.webm(\?|$)/i.test(src) ? "video/webm" : "video/mp4"} />
    </video>
  );
}
