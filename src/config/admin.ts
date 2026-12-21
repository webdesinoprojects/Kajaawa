/**
 * Admin names shared by the proxy, the auth code and the admin UI. Free of
 * server-only imports so `src/proxy.ts` and client components can use it.
 *
 * The admin is NOT at /admin/ (the client asked for an address that isn't easy to
 * guess). ADMIN_BASE is the only place it is spelled out, apart from what Next.js
 * needs written literally: the folders src/app/desk-7q4m9/ and src/app/api/desk-7q4m9/
 * and the `matcher` in src/proxy.ts. To change it, rename both folders and update
 * those three places. Never list it in robots.txt or the sitemap (that would
 * advertise it); the pages send noindex instead.
 *
 * Not a password: the login is the real protection. It only keeps the login page
 * out of bots' and casual visitors' way.
 */

/** Where the admin pages live. */
export const ADMIN_BASE = "/desk-7q4m9";
/** Where the admin API lives. */
export const ADMIN_API = `/api${ADMIN_BASE}`;

/** Name of the admin session cookie (its value is the secret, not the name). */
export const ADMIN_SESSION_COOKIE = "kajaawa_admin_session";

/**
 * A plain note ("1") the browser keeps while staff are logged in, readable by the website's
 * own script: only then does a page ask whether to show "Edit this page" (21 Dec 2026), so
 * visitors never send that request. Not proof of anything: the server checks the real login.
 */
export const STAFF_HINT_COOKIE = "kajaawa_staff";

export const ADMIN_PATHS = {
  home: `${ADMIN_BASE}/`,
  login: `${ADMIN_BASE}/login/`,
  account: `${ADMIN_BASE}/account/`,
  enquiries: `${ADMIN_BASE}/enquiries/`,
  cabEnquiries: `${ADMIN_BASE}/cab-enquiries/`,
  bookings: `${ADMIN_BASE}/bookings/`,
  experiences: `${ADMIN_BASE}/experiences/`,
  destinations: `${ADMIN_BASE}/destinations/`,
  tours: `${ADMIN_BASE}/tours/`,
  cabPages: `${ADMIN_BASE}/cab-pages/`,
  cabFares: `${ADMIN_BASE}/cab-fares/`,
  /** How many cabs each city has, by date, and booked / free (by city since 21 Dec 2026). */
  cabInventory: `${ADMIN_BASE}/cab-inventory/`,
  taxiPackages: `${ADMIN_BASE}/taxi-packages/`,
  pages: `${ADMIN_BASE}/pages/`,
  companyPages: `${ADMIN_BASE}/company-pages/`,
  redirects: `${ADMIN_BASE}/redirects/`,
  reviews: `${ADMIN_BASE}/reviews/`,
  attractions: `${ADMIN_BASE}/attractions/`,
  hotels: `${ADMIN_BASE}/hotels/`,
  gallery: `${ADMIN_BASE}/gallery/`,
  blog: `${ADMIN_BASE}/blog/`,
  homePage: `${ADMIN_BASE}/home-page/`,
  toursPage: `${ADMIN_BASE}/home-page/tours-page/`,
  siteSettings: `${ADMIN_BASE}/site-settings/`,
  labels: `${ADMIN_BASE}/labels/`,
  themes: `${ADMIN_BASE}/themes/`,
  blogCategories: `${ADMIN_BASE}/blog-categories/`,
  /** A saved post drawn as the website would, before it is published (outside the admin frame). */
  blogPreview: `${ADMIN_BASE}/blog-preview/`,
  staff: `${ADMIN_BASE}/staff/`,
  activity: `${ADMIN_BASE}/activity/`,
} as const;
