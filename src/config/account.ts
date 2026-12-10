/**
 * Customer account names shared by the server, the proxy and the browser. Free of
 * server-only imports. The customer login is separate from the admin login
 * (src/config/admin.ts): its own cookie and tables. See CUSTOMER_ACCOUNTS.md.
 */

/** Name of the customer session cookie (its value is the secret, not the name). */
export const CUSTOMER_SESSION_COOKIE = "kajaawa_session";

/** How long a customer stays logged in (decided 10 Dec 2026). */
export const CUSTOMER_SESSION_DAYS = 30;

/** The login code: its length, how long it works, how many wrong tries end it. */
export const LOGIN_CODE = {
  length: 6,
  validMinutes: 10,
  maxAttempts: 5,
  /** Wait this long before another code can be sent to the same email. */
  resendAfterSeconds: 60,
  /** At most this many codes an hour to one email. */
  maxPerHour: 5,
} as const;

/** The customer's pages. Never indexed; listed in src/content/served-paths.ts. */
export const ACCOUNT_PATHS = {
  home: "/account/",
  login: "/account/login/",
  details: "/account/details/",
  /** One booking's page: `${booking}KJ-2612-4F7Q/`. */
  booking: "/account/bookings/",
} as const;

/** The login page, coming back to `next` (a path on this site) afterwards. */
export const loginPath = (next?: string) => (next ? `${ACCOUNT_PATHS.login}?next=${encodeURIComponent(next)}` : ACCOUNT_PATHS.login);

export const ACCOUNT_API = {
  sendCode: "/api/account/otp/send/",
  verifyCode: "/api/account/otp/verify/",
  me: "/api/account/me/",
  logout: "/api/account/logout/",
  bookings: "/api/account/bookings/",
} as const;
