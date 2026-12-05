"use client";

/**
 * The homepage panorama video (tablet and desktop only; phones never download it).
 * Starts after the page has loaded; with "reduce motion" on, the still poster stays.
 */
import { useEffect, useRef } from "react";

export const HERO_VIDEO = {
  webm: "/media/home/hero-mountains.webm",
  mp4: "/media/home/hero-mountains.mp4",
  poster: "/media/home/hero-mountains-poster.webp",
};

export function HeroVideo({ label }: { label: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!wide || calm) return;
    video.preload = "auto";
    video.play().catch(() => {
      /* Autoplay blocked (e.g. low-power mode): the poster stays. */
    });
  }, []);

  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="none"
      poster={HERO_VIDEO.poster}
      aria-label={label}
      className="absolute inset-0 size-full object-cover will-change-transform"
    >
      <source src={HERO_VIDEO.webm} type="video/webm" />
      <source src={HERO_VIDEO.mp4} type="video/mp4" />
    </video>
  );
}
