/**
 * Keeps a visitor's place on the page after a reload (client request, 31 Dec 2026).
 *
 * The browser does this itself, but it can act while the page is still one screen tall (the
 * "Getting your page ready" screen), and then the visitor lands at the top; and some long pages
 * get shorter just after they load, which moves them again. So the place is noted when the page is
 * left, and after a reload the page is put back there as soon as it is tall enough, and held there
 * until it has settled. The first touch, scroll or key press ends it at once.
 *
 * An inline script in the root layout: it has to work before React does. Kept as text, so the
 * build can't change it.
 */
const HOLD_AFTER_LOAD_MS = 1_200;
const GIVE_UP_MS = 15_000;

export const reloadPlaceScript = `(function () {
  var KEY = "reload-place";
  var target = null; // where the visitor is being taken back to
  function here() { return location.pathname + location.search; }
  addEventListener("pagehide", function () {
    // Reloaded again before the place was reached: it still counts.
    try { sessionStorage.setItem(KEY, JSON.stringify({ page: here(), y: Math.round(target === null ? scrollY : target) })); } catch (e) {}
  });
  try {
    var visit = performance.getEntriesByType("navigation")[0];
    if (!visit || visit.type !== "reload" || location.hash) return;
    var saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved && saved.page === here() && saved.y > 0) target = saved.y;
  } catch (e) {}
  if (target === null) return;
  var signs = ["wheel", "touchstart", "pointerdown", "keydown"];
  function stop() {
    target = null;
    signs.forEach(function (s) { removeEventListener(s, stop, true); });
  }
  signs.forEach(function (s) { addEventListener(s, stop, { capture: true, passive: true }); });
  var loadedAt = 0;
  function hold(now) {
    if (target === null) return;
    if (!loadedAt && document.readyState === "complete") loadedAt = now;
    var last = now > ${GIVE_UP_MS} || (loadedAt > 0 && now - loadedAt > ${HOLD_AFTER_LOAD_MS});
    var lowest = document.documentElement.scrollHeight - innerHeight;
    // At the end, a page that is shorter than before goes as far down as it can.
    if ((lowest >= target || last) && Math.abs(scrollY - target) > 1) scrollTo({ top: target, behavior: "instant" });
    if (last) stop(); else requestAnimationFrame(hold);
  }
  requestAnimationFrame(hold);
})()`;
