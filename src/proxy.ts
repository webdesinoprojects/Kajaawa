import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_BASE, ADMIN_PATHS, ADMIN_SESSION_COOKIE } from "@/config/admin";
import { legacyUrl } from "@/config/site";
import cabBooking from "@/content/cab-booking/data.json";
import meghalaya from "@/content/destinations/data/meghalaya.json";
import cabIndex from "@/content/cabs/index.json";
import cabRedirects from "@/content/cabs/redirects.json";
import { destinationSlugs, liveDestinationSections } from "@/content/destinations/slugs";
import { isServedPath } from "@/content/served-paths";
import { isLiveSlug } from "@/server/content/live-slugs";
import tourArchive from "@/content/tour-archive.json";
import mediaManifest from "@/content/media-manifest.json";
import tourIndex from "@/content/tours/index.json";
import wpIds from "@/content/wp-ids.json";

/**
 * Runs only on /tours/*, /cars/*, /experiences/*, /destinations/*, /places/* and top-level pages, before rendering:
 *  - redirects that the live site performs (301), to the same targets;
 *  - a real 404 status for unknown slugs (prerendered pages stream their shell
 *    before a page could call notFound(), which would leave a 200).
 */
const knownTours = new Set(tourIndex.tours.map((t) => t.slug));
const knownCabs = new Set(cabIndex.slugs);
const knownDestinations = new Set<string>(destinationSlugs);
const knownPackages = new Set<string>(cabBooking.packages.map((p) => p.slug));
const liveSections = new Set<string>(liveDestinationSections);
const knownPlaces = new Set<string>(meghalaya.attractions.map((a) => a.slug));
const lastPagedUrl = tourArchive.lastPagedUrl;
const redirects = new Map<string, string>(cabRedirects.map((r) => [r.from, r.to]));

const media = mediaManifest as Record<string, string>;

/**
 * Old WordPress URLs that are not pages: photos (/wp-content/uploads/…, linked from
 * Google Images and other sites) go to the same photo here; the cab archive's page 2,
 * and the Yoast sitemaps go to their new equivalents. Returns a path, or null.
 */
function wordpressTarget(pathname: string): string | null {
  const upload = pathname.match(/^\/wp-content\/uploads\/.*\/([^/]+)$/);
  if (upload) {
    const name = decodeURIComponent(upload[1]!);
    return media[name] ?? media[name.replace(/-\d+x\d+(\.[a-z]+)$/i, "$1")] ?? media[name.replace(/-scaled(\.[a-z]+)$/i, "$1")] ?? null;
  }
  if (/^\/cars\/page\/\d+\/?$/.test(pathname)) return "/cars/";
  if (/^\/(?:[a-z]+-)?sitemap(?:_index)?\.xml$/.test(pathname) && pathname !== "/sitemap.xml") return "/sitemap.xml";
  return null;
}

/** Same redirects as the live site. Returns a site path, or null. */
function redirectTarget(pathname: string): string | null {
  const wp = wordpressTarget(pathname);
  if (wp) return wp;
  const exact = redirects.get(pathname.endsWith("/") ? pathname : `${pathname}/`);
  if (exact) return exact;
  const paged = pathname.match(/^\/tours\/page\/(\d+)\/?$/);
  if (!paged) return null;
  const n = Number(paged[1]);
  if (n === 1) return "/tours/";
  if (String(n) !== paged[1] && n >= 2 && n <= lastPagedUrl) return `/tours/page/${n}/`;
  return null;
}

async function isKnown(request: NextRequest, pathname: string): Promise<boolean> {
  const paged = pathname.match(/^\/tours\/page\/(\d+)\/?$/);
  if (paged) {
    const n = Number(paged[1]);
    return String(n) === paged[1] && n >= 2 && n <= lastPagedUrl;
  }
  const tour = pathname.match(/^\/tours\/([^/]+)\/?$/);
  if (tour) return knownTours.has(tour[1]);
  const cab = pathname.match(/^\/cars\/([^/]+)\/?$/);
  if (cab) return knownCabs.has(cab[1]);
  const experience = pathname.match(/^\/experiences\/([^/]+)\/?$/);
  // Experiences live in the database; the proxy asks the app which are published.
  if (experience) return isLiveSlug("experiences", experience[1], internalOrigin(request));
  const pkg = pathname.match(/^\/taxi-packages\/([^/]+)\/?$/);
  if (pkg) return knownPackages.has(pkg[1]);
  const place = pathname.match(/^\/destinations\/([^/]+)\/attractions\/([^/]+)\/?$/);
  if (place) return knownDestinations.has(place[1]) && knownPlaces.has(place[2]);
  // Top-level pages and /places/*: only the old site's pages (and this app's own routes) exist.
  if (/^\/[^/.]+\/?$/.test(pathname) || /^\/(places|blog)\/[^/]+\/?$/.test(pathname)) {
    const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
    return isServedPath(path) || path === "/feed/";
  }
  const destination = pathname.match(/^\/destinations\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (destination) return knownDestinations.has(destination[1]) && (!destination[2] || liveSections.has(destination[2]));
  return true;
}

/** Absolute URL on the public host. Behind nginx the app's own URL is internal (localhost:3120). */
function publicUrl(request: NextRequest, path: string): URL {
  const host = request.headers.get("host") ?? "";
  const proto = request.headers.get("x-forwarded-proto") === "https" ? "https" : request.nextUrl.protocol.replace(":", "");
  if (/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return new URL(path, `${proto}://${host}`);
  return Object.assign(request.nextUrl.clone(), { pathname: path });
}

/**
 * <ADMIN_BASE>/*: a quick check only. No session cookie → the login page. With a cookie the
 * request goes on, and the page's own guard (features/auth/server/guards.ts) checks the
 * session in the database. Never a real security check: no database here, by design.
 */
function adminGate(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === ADMIN_PATHS.login || pathname === ADMIN_PATHS.login.slice(0, -1);
  let response: NextResponse;
  if (!isLogin && !request.cookies.has(ADMIN_SESSION_COOKIE)) {
    response = NextResponse.redirect(publicUrl(request, ADMIN_PATHS.login), 307);
  } else {
    response = NextResponse.next();
  }
  // With the admin layout's metadata. (Not in robots.txt: listing it there would advertise the address.)
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/** This app's own address, over plain http (see the not-found rewrite below for why). */
function internalOrigin(request: NextRequest): string {
  return `http://${request.nextUrl.host}`;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`)) return adminGate(request);

  // WordPress shortlinks (/?p=37, /?page_id=37) 301 to the page, as on the old site.
  if (pathname === "/") {
    const id = searchParams.get("p") ?? searchParams.get("page_id");
    const path = id ? (wpIds as Record<string, string>)[id] : undefined;
    if (path) return NextResponse.redirect(publicUrl(request, path), 301);
    return NextResponse.next();
  }

  const to = redirectTarget(pathname);
  if (to) {
    // Pages not rebuilt yet still live on WordPress; send visitors there instead of a 404.
    // Files (photos, sitemap) and rebuilt pages are served here.
    const target = isServedPath(to) || /\.[a-z0-9]+$/i.test(to) ? publicUrl(request, to) : new URL(legacyUrl(to));
    return NextResponse.redirect(target, 301);
  }

  if (!(await isKnown(request, pathname))) {
    // No route exists at this path, so Next renders app/not-found.tsx with status 404.
    //
    // Why the target is forced to plain http: on the VPS the app runs with
    // `next start -H 127.0.0.1` behind nginx (X-Forwarded-Proto: https). Next compares
    // rewrites against "https://127.0.0.1:<port>", but inside the proxy every URL's
    // host is normalised to "localhost", so the origins never match and Next proxies
    // the rewrite to itself over the network. With an https target that hits the
    // plain-http port and fails (500). With http it reaches this same server and
    // returns the not-found page with status 404. The target is fixed — this app's
    // own not-found route on its own port — and never built from request input.
    const target = request.nextUrl.clone();
    target.protocol = "http:";
    // Two segments: no route matches it (a single segment would hit app/[page]).
    target.pathname = "/__not-found__/404/";
    target.search = "";
    return NextResponse.rewrite(target);
  }
  return NextResponse.next();
}

export const config = {
  // No trailing "/" in these patterns, even though every URL ends in one (trailingSlash: true).
  // Next matches them against the path without its trailing slash. With "/tours/:slug/"
  // style patterns, `next dev` (16.4) never ran the proxy for those URLs and sent back an empty page.
  // The first two are the admin (ADMIN_BASE in src/config/admin.ts): Next needs them written out here.
  // /admin/ itself is no longer special: it is an unknown page (404) via "/:page".
  matcher: ["/desk-7q4m9", "/desk-7q4m9/:path*", "/tours/:slug", "/tours/page/:n", "/cars/:slug", "/experiences/:slug", "/destinations/:slug", "/destinations/:slug/tours", "/taxi-packages/:slug", "/destinations/:slug/experiences", "/destinations/:slug/attractions", "/destinations/:slug/cabs", "/destinations/:slug/attractions/:place", "/:page", "/places/:slug", "/blog/:slug", "/", "/cars/page/:n", "/wp-content/uploads/:path*", "/((?:[a-z]+-)?sitemap(?:_index)?\.xml)"],
};
