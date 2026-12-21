import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, STAFF_HINT_COOKIE } from "@/config/admin";
import { isProduction } from "@/config/server-env";

/**
 * The admin session COOKIE only: make a token, set it, read it, clear it.
 * No database here. `features/auth/server/auth.service.ts` saves and looks up
 * sessions (by the token's hash) in `admin_sessions`.
 *
 * The browser keeps a random 32-byte token. The database keeps only its SHA-256
 * hash, so a leaked copy of the database can't be used to log in.
 *
 * Setting and clearing work only in Route Handlers and Server Functions
 * (Next.js rule). Reading works in Server Components too, inside <Suspense>.
 */

/** The cookie name lives in src/config/admin.ts so `proxy.ts` can check for it too. */
export const SESSION_COOKIE = ADMIN_SESSION_COOKIE;

/** How long a login lasts. */
export const SESSION_DAYS = 7;

const TOKEN_BYTES = 32;
/** base64url of 32 bytes is exactly 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A new session token (for the cookie) and its hash (for the database). */
export function createSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  return { token, tokenHash: hashSessionToken(token) };
}

/** SHA-256 of the token, as 64 hex characters: what `admin_sessions.tokenHash` stores. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** When a session made now should end. */
export function sessionExpiry(now = new Date()): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

/** Puts the token in the browser. Route Handlers and Server Functions only. */
export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript in the page can't read it
    secure: isProduction, // https only on the live site
    sameSite: "strict", // not sent from other sites' forms or links (CSRF)
    path: "/", // the admin pages (ADMIN_BASE) and the admin API (ADMIN_API)
    expires: expiresAt,
    priority: "high",
  });
  // The page script's "staff are logged in here" note (STAFF_HINT_COOKIE), for as long.
  (await cookies()).set(STAFF_HINT_COOKIE, "1", { httpOnly: false, secure: isProduction, sameSite: "lax", path: "/", expires: expiresAt });
}

/** Removes the staff note only (its login has ended elsewhere). Route Handlers and Server Functions only. */
export async function clearStaffHintCookie(): Promise<void> {
  (await cookies()).set(STAFF_HINT_COOKIE, "", { httpOnly: false, secure: isProduction, sameSite: "lax", path: "/", maxAge: 0 });
}

/**
 * The token from the request's cookie, or null when there is none or it isn't
 * shaped like one of ours (so junk never reaches the database lookup).
 */
export async function readSessionToken(): Promise<string | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return value && TOKEN_PATTERN.test(value) ? value : null;
}

/** Removes the cookie (logout, expired or unknown session). Route Handlers and Server Functions only. */
export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  await clearStaffHintCookie();
}
