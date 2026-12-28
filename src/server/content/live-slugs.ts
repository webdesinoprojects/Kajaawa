/**
 * For src/proxy.ts only: is this a published content page? Is this old address redirected?
 *
 * The proxy never touches the database (by design, see proxy.ts), so it asks this
 * app's own /api/content/live-slugs/ route and keeps the answer in memory for
 * REFRESH_MS. After that a fresh one loads in the background. When the answer would
 * be "not found", the request asks again right away (at most once every RECHECK_MS,
 * so unknown URLs can't make it ask on every hit) and waits for that answer.
 *
 * So a page published in the admin is reachable at once, and an unpublished one
 * gets its 404 here within about REFRESH_MS. If the lists can't be read (app starting, database
 * down), the last good ones stay in use and a slug that isn't on them counts as known: the
 * page itself then decides (it shows the not-found page if the record doesn't exist), which
 * is better than 404-ing real pages. After a failure nothing asks again until a pause is
 * over (RETRY_MS, doubling up to RETRY_MAX_MS), so visitors don't each wait for a timeout.
 *
 * No server-only imports: the proxy is bundled apart from the app.
 */

/** "pages" are full addresses ("/meghalaya-tour-packages/"), the rest slugs. */
type Kind = "tours" | "experiences" | "destinations" | "attractions" | "themes" | "experienceThemes" | "attractionThemes" | "sections" | "cabs" | "pages" | "blog" | "packages";
type LiveSlugs = Record<Kind, ReadonlySet<string>>;

/** Where an old address goes, and with which status (301 or 302). */
export type RedirectTarget = { to: string; status: number };

const REFRESH_MS = 15_000;
/** "Not found" answers older than this are checked again before a 404. */
const RECHECK_MS = 2_000;
const FETCH_TIMEOUT_MS = 3_000;
/** Pause after a failed load; doubles with each failure in a row, up to RETRY_MAX_MS. */
const RETRY_MS = 2_000;
const RETRY_MAX_MS = 15_000;

const store = globalThis as typeof globalThis & {
  __kajaawaLiveSlugs?: {
    /** When the lists were last read successfully. */
    at: number;
    /** Failed loads in a row since then; no new load before `retryAt`. */
    failures: number;
    retryAt: number;
    slugs: LiveSlugs | null;
    redirects: ReadonlyMap<string, RedirectTarget> | null;
    loading: Promise<void> | null;
  };
};
const state = (store.__kajaawaLiveSlugs ??= { at: 0, failures: 0, retryAt: 0, slugs: null, redirects: null, loading: null });

/**
 * True when `slug` is published, or when that can't be known right now.
 * `origin` is this app's own internal address (see proxy.ts for why plain http).
 */
export async function isLiveSlug(kind: Kind, slug: string, origin: string): Promise<boolean> {
  const age = Date.now() - state.at;
  const known = state.slugs?.[kind]?.has(slug);
  // Not on the list (or no list yet): ask again unless the list is only a moment old, and
  // wait for it, so a page published a moment ago never gets a false 404. Otherwise refresh
  // in the background once the list is old; a page unpublished a moment ago may pass for a
  // few seconds.
  const due = known ? age > REFRESH_MS : age > RECHECK_MS;
  if (due) refresh(origin);
  if (!known && state.loading) await state.loading;
  if (state.failures > 0 || !state.slugs?.[kind]) return true;
  return state.slugs[kind].has(slug);
}

/**
 * Where the old address `path` (with a trailing slash) is redirected, or null. Every
 * request asks this first, so a miss never asks the app again: the list loads once
 * (the first request waits for it) and then refreshes in the background every
 * REFRESH_MS. A redirect added in the admin works within about that time. If the
 * list can't be read, nothing is redirected and the page itself decides.
 */
export async function redirectFor(path: string, origin: string): Promise<RedirectTarget | null> {
  const due = !state.redirects || Date.now() - state.at > REFRESH_MS;
  if (due) refresh(origin);
  if (!state.redirects && state.loading) await state.loading;
  return state.redirects?.get(path) ?? null;
}

/** Starts a load, unless one is running or the pause after a failure isn't over. */
function refresh(origin: string): void {
  if (state.loading || Date.now() < state.retryAt) return;
  state.loading = load(origin).finally(() => {
    state.loading = null;
  });
}

async function load(origin: string): Promise<void> {
  try {
    const res = await fetch(new URL("/api/content/live-slugs/", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as Partial<Record<Kind | "redirects", unknown>>;
    const set = (kind: Kind) => {
      const list = body[kind];
      if (!Array.isArray(list)) throw new Error("Unexpected answer");
      return new Set(list.filter((s): s is string => typeof s === "string"));
    };
    if (!Array.isArray(body.redirects)) throw new Error("Unexpected answer");
    const redirects = new Map<string, RedirectTarget>();
    for (const r of body.redirects as unknown[]) {
      const { from, to, status } = (r ?? {}) as Record<string, unknown>;
      if (typeof from === "string" && typeof to === "string" && (status === 301 || status === 302)) redirects.set(from, { to, status });
    }
    state.slugs = {
      tours: set("tours"),
      experiences: set("experiences"),
      destinations: set("destinations"),
      attractions: set("attractions"),
      themes: set("themes"),
      experienceThemes: set("experienceThemes"),
      attractionThemes: set("attractionThemes"),
      sections: set("sections"),
      cabs: set("cabs"),
      pages: set("pages"),
      blog: set("blog"),
      packages: set("packages"),
    };
    state.redirects = redirects;
    state.at = Date.now();
    state.failures = 0;
    state.retryAt = 0;
  } catch (error) {
    // Keep the last good answer (or none); try again on the first request after the pause.
    const pause = Math.min(RETRY_MS * 2 ** state.failures, RETRY_MAX_MS);
    state.failures += 1;
    state.retryAt = Date.now() + pause;
    console.error(`[proxy] Could not read the live content slugs (failure ${state.failures} in a row, next try in ${pause / 1000} s):`, error);
  }
}
