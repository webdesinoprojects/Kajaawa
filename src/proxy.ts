import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_BASE, ADMIN_PATHS, ADMIN_SESSION_COOKIE } from "@/config/admin";
import { legacyUrl, SITEMAP_PATH } from "@/config/site";
import { RESERVED_BLOG_SLUGS } from "@/content/blog/slugs";
import { destinationPath, oldSectionTarget, oldThemePageTarget, parseThemePageSegment, sectionAt } from "@/content/destinations/slugs";
import { hasAddressCode } from "@/content/address-codes";
import { packagePath } from "@/features/cab-booking/search";
import { PAGE_PATH_PATTERN } from "@/content/pages/categories";
import { accountPaths, isServedPath, servedPaths } from "@/content/served-paths";
import { isLiveSlug, redirectFor, type RedirectTarget } from "@/server/content/live-slugs";
import tourArchive from "@/content/tour-archive.json";
import { originalPhotoFor, photoCopyFor } from "@/content/old-photos";
import wpIds from "@/content/wp-ids.json";

/**
 * Runs only on /tours/*, /cars/*, /experiences/*, /destinations/*, /places/* and top-level pages, before rendering:
 *  - redirects that the live site performs (301), to the same targets;
 *  - a real 404 status for unknown slugs (prerendered pages stream their shell
 *    before a page could call notFound(), which would leave a 200).
 */

/**
 * The old site's numbered tour lists, /tours/page/1/ … /tours/page/10/: each only repeated /tours/,
 * and Google reported them as duplicates, so they go there (client request, 2 Jan 2027).
 */
function isOldTourListPage(pathname: string): boolean {
  const n = Number(pathname.match(/^\/tours\/page\/(\d+)\/?$/)?.[1]);
  return n >= 1 && n <= tourArchive.lastPagedUrl;
}

/**
 * True on the server, where nginx serves the old uploads folder at /wp-content/uploads/. There,
 * links to the leftover copies in public/media go to the original photo (26 Dec 2026). With
 * `npm run dev` nothing serves that folder, so it is the other way round: the old addresses go
 * to the copies. Never both, or the two would redirect to each other for ever.
 */
const UPLOADS_SERVED = process.env.NODE_ENV === "production";

/**
 * Old WordPress URLs that are not pages: photos (/wp-content/uploads/…, linked from
 * Google Images and other sites) go to the same photo in /media where the uploads folder
 * isn't served (see UPLOADS_SERVED); the cab archive's page 2,
 * and the Yoast sitemaps go to their new equivalents. Returns a path, or null.
 */
function wordpressTarget(pathname: string): string | null {
  if (pathname.startsWith("/wp-content/uploads/")) return UPLOADS_SERVED ? null : photoCopyFor(pathname);
  if (/^\/cars\/page\/\d+\/?$/.test(pathname)) return "/cars/";
  // The old Yoast sitemaps go to /sitemap.xml, which lists the same old pages (24 Dec 2026).
  if (/^\/(?:[a-z]+-)?sitemap(?:_index)?\.xml$/.test(pathname) && pathname !== SITEMAP_PATH) return SITEMAP_PATH;
  return null;
}

/**
 * Same redirects as the live site, plus those added in the admin (the `redirects`
 * table, read through the app). Returns a site path or web address with its status, or null.
 */
async function redirectTarget(request: NextRequest, pathname: string): Promise<RedirectTarget | null> {
  const wp = wordpressTarget(pathname);
  if (wp) return { to: wp, status: 301 };
  // Theme pages moved to the client's address style (21 Dec 2026): /destinations/x/tours/family/ → /destinations/x/family-tours/.
  const theme = oldThemePageTarget(pathname);
  if (theme) return { to: theme, status: 301 };
  // New pages' other places in the client's style (21 Dec 2026): a new destination's sections under
  // their new names, new attractions at /attractions/<slug>/, new taxi packages at /cars/<slug>/.
  const section = oldSectionTarget(pathname);
  if (section) return { to: section, status: 301 };
  const pkg = pathname.match(/^\/taxi-packages\/([^/]+)\/?$/);
  if (pkg && hasAddressCode(pkg[1]!, "taxiPackage")) return { to: packagePath(pkg[1]!), status: 301 };
  const stored = await redirectFor(pathname.endsWith("/") ? pathname : `${pathname}/`, internalOrigin(request));
  if (stored) return stored;
  return isOldTourListPage(pathname) ? { to: "/tours/", status: 301 } : null;
}

async function isKnown(request: NextRequest, pathname: string): Promise<boolean> {
  // The numbered tour lists that existed are redirected above; any other number is a 404.
  if (/^\/tours\/page\/\d+\/?$/.test(pathname)) return false;
  const tour = pathname.match(/^\/tours\/([^/]+)\/?$/);
  // Tours live in the database; the proxy asks the app which are published.
  // Experiences share this address style (/tours/<slug>/), so either kind counts.
  if (tour) return (await isLiveSlug("tours", tour[1]!, internalOrigin(request))) || isLiveSlug("experiences", tour[1]!, internalOrigin(request));
  const cab = pathname.match(/^\/cars\/([^/]+)\/?$/);
  // Cab pages live in the database; the proxy asks the app which are published. So do the taxi
  // packages added in the client's address style ("…-tp101"), which live here too (21 Dec 2026).
  if (cab) return hasAddressCode(cab[1]!, "taxiPackage") ? isLiveSlug("packages", cab[1]!, internalOrigin(request)) : isLiveSlug("cabs", cab[1]!, internalOrigin(request));
  const newPlace = pathname.match(/^\/attractions\/([^/]+)\/?$/);
  // Attractions added in the client's address style ("…-a101", 21 Dec 2026); no other attraction lives here.
  if (newPlace) return hasAddressCode(newPlace[1]!, "attraction") && isLiveSlug("attractions", newPlace[1]!, internalOrigin(request));
  const experience = pathname.match(/^\/experiences\/([^/]+)\/?$/);
  // Experiences live in the database; the proxy asks the app which are published.
  // An experience is a tour since 18 Dec 2026 (one tour list); one not moved yet is in its own list.
  if (experience) return (await isLiveSlug("tours", experience[1], internalOrigin(request))) || isLiveSlug("experiences", experience[1], internalOrigin(request));
  const pkg = pathname.match(/^\/taxi-packages\/([^/]+)\/?$/);
  // Taxi packages live in the database; the proxy asks the app which are published.
  if (pkg) return isLiveSlug("packages", pkg[1]!, internalOrigin(request));
  const place = pathname.match(/^\/destinations\/([^/]+)\/attractions\/([^/]+)\/?$/);
  // Destinations and their attractions live in the database too.
  if (place) return isLiveSlug("attractions", `${place[1]}/${place[2]}`, internalOrigin(request));
  // A destination's theme page ("/destinations/x/family-tours/", "/destinations/x/adventure-things-to-do/", "…/waterfalls-places/",
  // 21 Dec 2026) exists while its theme has tours (or things to do) and its own-page switch is on.
  const themePage = pathname.match(/^\/destinations\/([^/]+)\/([^/]+)\/?$/);
  const theme = themePage && !sectionAt(themePage[1]!, themePage[2]!) ? parseThemePageSegment(themePage[2]!) : null;
  if (themePage && theme) {
    const kind = theme.kind === "tours" ? "themes" : theme.kind === "things" ? "experienceThemes" : "attractionThemes";
    return isLiveSlug(kind, `${themePage[1]}/${theme.theme}`, internalOrigin(request));
  }
  const post = pathname.match(/^\/blog\/([^/]+)\/?$/);
  // Blog posts live in the database; the proxy asks the app which are published.
  // /blog/categories/ and /blog/destinations/ are the blog's own list pages (16 Dec 2026).
  if (post) return RESERVED_BLOG_SLUGS.has(post[1]!) || isLiveSlug("blog", post[1]!, internalOrigin(request));
  // Top-level pages and /places/*: only the old site's pages (and this app's own routes) exist.
  // Those still in JSON are known here; those in the database (MOVE_PLAN.md) are asked about.
  if (/^\/[^/.]+\/?$/.test(pathname) || /^\/places\/[^/]+\/?$/.test(pathname)) {
    const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
    if (path === "/feed/" || servedPaths.has(path) || accountPaths.has(path)) return true;
    return isLiveSlug("pages", path, internalOrigin(request));
  }
  const destination = pathname.match(/^\/destinations\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (destination) {
    // Each section under its folder name for this destination ("things-to-do" for a new one, 21 Dec 2026).
    if (destination[2] && !sectionAt(destination[1]!, destination[2])) return false;
    return isLiveSlug("destinations", destination[1]!, internalOrigin(request));
  }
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

  // Leftover photo copies, and Next.js's resized versions of them, go to the original photo.
  // Everything else there (the home film and its poster) is served as it is.
  if (pathname.startsWith("/media/") || pathname.startsWith("/_next/image")) {
    const original = UPLOADS_SERVED ? originalPhotoFor(pathname, searchParams.get("url")) : null;
    return original ? NextResponse.redirect(publicUrl(request, original), 301) : NextResponse.next();
  }

  // WordPress shortlinks (/?p=37, /?page_id=37) 301 to the page, as on the old site.
  if (pathname === "/") {
    const id = searchParams.get("p") ?? searchParams.get("page_id");
    const path = id ? (wpIds as Record<string, string>)[id] : undefined;
    if (path) return NextResponse.redirect(publicUrl(request, path), 301);
    return NextResponse.next();
  }

  const redirect = await redirectTarget(request, pathname);
  if (redirect) {
    const { to, status } = redirect;
    // A full web address goes there as it is. Pages not rebuilt yet still live on
    // WordPress; send visitors there instead of a 404. Files (photos, sitemap), rebuilt
    // pages, and pages in the database (e.g. one moved to a new address in the admin)
    // are served here.
    const local =
      isServedPath(to) ||
      /\.[a-z0-9]+$/i.test(to) ||
      (PAGE_PATH_PATTERN.test(to) && (await isLiveSlug("pages", to, internalOrigin(request))));
    const target = /^https?:\/\//i.test(to) ? new URL(to) : local ? publicUrl(request, to) : new URL(legacyUrl(to));
    return NextResponse.redirect(target, status);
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

  // A destination's page with nothing in it (no tours, say) goes to its main page (client
  // request, 26 Dec 2026). 307, not 301: the page opens by itself once something is added.
  const page = pathname.match(/^\/destinations\/([^/]+)\/([^/]+)\/?$/);
  const section = page && sectionAt(page[1]!, page[2]!);
  if (page && section && !(await isLiveSlug("sections", `${page[1]}/${section}`, internalOrigin(request)))) {
    return NextResponse.redirect(publicUrl(request, destinationPath(page[1]!)), 307);
  }
  return NextResponse.next();
}

export const config = {
  // No trailing "/" in these patterns, even though every URL ends in one (trailingSlash: true).
  // Next matches them against the path without its trailing slash. With "/tours/:slug/"
  // style patterns, `next dev` (16.4) never ran the proxy for those URLs and sent back an empty page.
  // The first two are the admin (ADMIN_BASE in src/config/admin.ts): Next needs them written out here.
  // /admin/ itself is no longer special: it is an unknown page (404) via "/:page".
  matcher: ["/desk-7q4m9", "/desk-7q4m9/:path*", "/tours/:slug", "/tours/page/:n", "/cars/:slug", "/experiences/:slug", "/destinations/:slug", "/destinations/:slug/tours", "/destinations/:slug/tours/:theme", "/destinations/:slug/experiences/:theme", "/destinations/:slug/:section", "/taxi-packages/:slug", "/destinations/:slug/experiences", "/destinations/:slug/attractions", "/destinations/:slug/cabs", "/destinations/:slug/attractions/:place", "/attractions/:slug", "/:page", "/places/:slug", "/blog/:slug", "/", "/cars/page/:n", "/wp-content/uploads/:path*", "/media/(cabs|home|pages|tours)/:file", "/_next/image", "/((?:[a-z]+-)?sitemap(?:_index)?\.xml)"],
};
