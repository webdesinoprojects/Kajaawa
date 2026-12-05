import "server-only";
import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";
import { hasPermission, type Permission, type Role } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { getSessionUser, touchSession, type SessionUser } from "./auth.service";

/**
 * Access checks for the admin. Call one at the top of every admin page and every
 * admin API route. They check the database each time (through getSessionUser), so
 * logout, deactivation and permission changes apply at once.
 *
 * Page versions (Server Components) redirect:
 *   - not logged in                 → <ADMIN_BASE>/login/
 *   - must change password first    → <ADMIN_BASE>/account/
 *   - missing permission or role    → <ADMIN_BASE>/ (the dashboard shows only what they may open)
 *
 * API versions (Route Handlers) throw ApiError, which withErrorHandler turns into
 * 401 / 403. They also refuse requests sent from another website (CSRF).
 *
 * proxy.ts only does a quick "is there a cookie?" redirect. These guards are the
 * real check.
 */

export { ADMIN_PATHS };

type Options = {
  /**
   * Let a user who must change their password through. Only for the account page
   * and the change-password API; everything else sends them to change it first.
   */
  allowPasswordChange?: boolean;
};

// ─── Pages ───────────────────────────────────────────────────────────────────

/** The logged-in admin, or a redirect to the login page. */
export async function requireUser(options: Options = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(ADMIN_PATHS.login);
  if (user.mustChangePassword && !options.allowPasswordChange) redirect(ADMIN_PATHS.account);
  return user;
}

/** The logged-in admin who has `permission`, or a redirect. */
export async function requirePermission(permission: Permission, options: Options = {}): Promise<SessionUser> {
  const user = await requireUser(options);
  if (!hasPermission(user, permission)) redirect(ADMIN_PATHS.home);
  return user;
}

/** The logged-in admin with `role`, or a redirect. Staff management uses requireRole("admin"). */
export async function requireRole(role: Role, options: Options = {}): Promise<SessionUser> {
  const user = await requireUser(options);
  if (user.role !== role) redirect(ADMIN_PATHS.home);
  return user;
}

// ─── API routes ──────────────────────────────────────────────────────────────

/** The logged-in admin, or ApiError 401/403. */
export async function requireUserApi(request: Request, options: Options = {}): Promise<SessionUser> {
  assertSameOrigin(request);
  const user = await getSessionUser();
  if (!user) throw ApiError.unauthorized("Please log in again.");
  if (user.mustChangePassword && !options.allowPasswordChange) throw ApiError.forbidden("Change your password first.");
  await touchSession(user.sessionId);
  return user;
}

/** The logged-in admin who has `permission`, or ApiError 401/403. */
export async function requirePermissionApi(request: Request, permission: Permission, options: Options = {}): Promise<SessionUser> {
  const user = await requireUserApi(request, options);
  if (!hasPermission(user, permission)) throw ApiError.forbidden();
  return user;
}

/** The logged-in admin with `role`, or ApiError 401/403. */
export async function requireRoleApi(request: Request, role: Role, options: Options = {}): Promise<SessionUser> {
  const user = await requireUserApi(request, options);
  if (user.role !== role) throw ApiError.forbidden();
  return user;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF check for admin API routes, including login (which has no session yet).
 * API routes don't get the built-in origin check that Server Actions have.
 *
 * Refuses a request that changes something (POST, PATCH, DELETE…) when the browser
 * says it came from another site. Browsers always send `Origin` (and usually
 * `Sec-Fetch-Site`) on these requests. Tools like Postman send neither and are let
 * through: they have no victim's cookie to misuse. The cookie's `sameSite: strict`
 * is a second layer.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;

  if (request.headers.get("sec-fetch-site") === "cross-site") throw ApiError.forbidden("This request came from another website.");

  const origin = request.headers.get("origin");
  if (!origin) return;

  // Behind nginx the public host may be in X-Forwarded-Host; otherwise Host.
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim().toLowerCase();
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw ApiError.forbidden("This request came from another website.");
  }
  if (!host || originHost !== host) throw ApiError.forbidden("This request came from another website.");
}
