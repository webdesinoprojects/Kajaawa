import { loadMotionKit } from "./motion-kit";

/**
 * Glide back up to the top of `el` after something on the page has folded shut ("Show
 * fewer reviews", "Read less"), if its top has gone up under the sticky header and tabs.
 * `el` needs a scroll margin (scroll-mt-*) as tall as those bars: it is both where the
 * glide stops and how "out of view" is judged.
 *
 * Folding changes the page's height, and the motion director then refreshes ScrollTrigger
 * (motion-director.tsx). Each refresh jumps to the top and back, which cancels a glide
 * under way, so for a moment the glide is started again after every refresh. A fold that
 * animates its height (Read less) causes several in a row.
 */
export function glideBackTo(el: HTMLElement): void {
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  if (el.getBoundingClientRect().top >= margin) return;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const glide = () => requestAnimationFrame(() => el.scrollIntoView({ behavior, block: "start" }));
  glide();
  void loadMotionKit()
    .then(({ ScrollTrigger }) => {
      ScrollTrigger.addEventListener("refresh", glide);
      window.setTimeout(() => ScrollTrigger.removeEventListener("refresh", glide), 1500);
    })
    .catch(() => {});
}
