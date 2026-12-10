import "server-only";
import { cookies } from "next/headers";
import { CUSTOMER_SESSION_COOKIE, CUSTOMER_SESSION_DAYS } from "@/config/account";
import { isProduction } from "@/config/server-env";

export { createSessionToken, hashSessionToken } from "./session";

/**
 * The customer session COOKIE only: set it, read it, clear it. Same token scheme as
 * the admin cookie (src/server/auth/session.ts): the browser keeps a random token,
 * `customer_sessions` keeps only its SHA-256 hash.
 *
 * Differences from the admin cookie:
 * - 30 days instead of 7.
 * - `sameSite: "lax"`, not "strict": Cashfree sends the customer back to
 *   /booking/<ref>/ from its own site, and a strict cookie would not be sent on that
 *   visit, so they would look logged out. POST routes still refuse other websites
 *   (assertSameOrigin), and lax never sends the cookie with another site's POST.
 */

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** When a customer session made now should end. */
export function customerSessionExpiry(now = new Date()): Date {
  return new Date(now.getTime() + CUSTOMER_SESSION_DAYS * 24 * 60 * 60 * 1000);
}

/** Puts the token in the browser. Route Handlers and Server Functions only. */
export async function setCustomerCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
}

/** The token from the request's cookie, or null when there is none or it isn't shaped like ours. */
export async function readCustomerToken(): Promise<string | null> {
  const value = (await cookies()).get(CUSTOMER_SESSION_COOKIE)?.value;
  return value && TOKEN_PATTERN.test(value) ? value : null;
}

/** Removes the cookie. Route Handlers and Server Functions only. */
export async function clearCustomerCookie(): Promise<void> {
  (await cookies()).set(CUSTOMER_SESSION_COOKIE, "", { httpOnly: true, secure: isProduction, sameSite: "lax", path: "/", maxAge: 0 });
}
