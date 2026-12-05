import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { cache } from "react";
import { recordAudit } from "@/features/audit/server/audit.service";
import { hashPassword, needsRehash, verifyPassword } from "@/server/auth/password";
import { describeAccess, normalizePermissions, type Permission, type Role } from "@/server/auth/permissions";
import { clearSessionCookie, createSessionToken, hashSessionToken, readSessionToken, sessionExpiry, setSessionCookie } from "@/server/auth/session";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { authFieldErrors, changePasswordSchema, loginSchema, type ChangePasswordField, type LoginField } from "../auth.schema";

/**
 * Admin login, logout, "who is logged in", and changing your own password.
 * Database sessions: see src/server/auth/session.ts for the cookie side.
 * Users and sessions live in PostgreSQL (`admin_users`, `admin_sessions`, via Prisma).
 *
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response. A database that is down becomes a 503 there too.
 */

/** The logged-in admin, as the rest of the app sees it. Never includes the password hash. */
export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: Permission[];
  /** Always true here: inactive users have no session user. Kept so `hasPermission()` can take this object. */
  active: true;
  mustChangePassword: boolean;
  /** This browser's session row, so a password change can keep it and log out the others. */
  sessionId: string;
};

export type LoginMeta = { ip: string; userAgent: string | null };

const WRONG_LOGIN = "Wrong email or password.";
const MINUTE = 60_000;

/** Any login attempts from one IP: 20 per 15 minutes. */
const loginsPerIp = createRateLimiter("admin-login-ip", { windowMs: 15 * MINUTE, max: 20 });
/** Failed logins for one email: 5 per 15 minutes. Cleared by a successful login. */
const failuresPerEmail = createRateLimiter("admin-login-email", { windowMs: 15 * MINUTE, max: 5 });
/** Wrong "current password" when changing it: 5 per 15 minutes per user. */
const passwordChangeFailures = createRateLimiter("admin-password-change", { windowMs: 15 * MINUTE, max: 5 });

/** Update a session's `lastSeenAt` at most this often, to keep writes rare. */
const TOUCH_EVERY_MS = 5 * MINUTE;

/** The user fields a session needs. Never the password hash. */
const SESSION_USER_FIELDS = { id: true, email: true, name: true, role: true, permissions: true, active: true, mustChangePassword: true } as const;

/**
 * A real hash of a random password, made once. When the email is unknown we still
 * check the password against this, so the reply takes the same time whether or
 * not the account exists.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(18).toString("base64url")));

const minutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

/**
 * Logs in with email and password: checks the form, limits attempts, checks the
 * password, saves a session and sets the cookie. Route Handlers / Server Functions only.
 *
 * Wrong email, wrong password and a deactivated account all get the same reply,
 * so nobody can find out which emails exist.
 */
export async function login(raw: unknown, meta: LoginMeta): Promise<{ user: SessionUser }> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(authFieldErrors<LoginField>(parsed.error));
  const { email, password } = parsed.data;

  const byIp = loginsPerIp.take(meta.ip);
  if (!byIp.allowed) throw ApiError.rateLimited(byIp.retryAfterSec, `Too many login attempts. Try again in ${minutes(byIp.retryAfterSec)} minutes.`);
  const byEmail = failuresPerEmail.peek(email);
  if (!byEmail.allowed) throw ApiError.rateLimited(byEmail.retryAfterSec, `Too many failed logins. Try again in ${minutes(byEmail.retryAfterSec)} minutes.`);

  const db = getDb();
  const user = await db.adminUser.findUnique({ where: { email }, omit: { passwordHash: false } });
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !passwordOk || !user.active) {
    failuresPerEmail.take(email);
    throw ApiError.unauthorized(WRONG_LOGIN);
  }
  failuresPerEmail.reset(email);

  const now = new Date();
  const { token, tokenHash } = createSessionToken();
  const expiresAt = sessionExpiry(now);
  const session = await db.adminSession.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt,
      lastSeenAt: now,
      ip: meta.ip.slice(0, 64),
      userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
    },
    select: { id: true },
  });

  // Save a stronger hash if the cost settings were raised since this password was set.
  const rehash = needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(password) } : {};
  await db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: now, ...rehash } });

  // Logging in again from the same browser: end its previous session instead of leaving it to expire.
  const previous = await readSessionToken();
  if (previous) await db.adminSession.deleteMany({ where: { tokenHash: hashSessionToken(previous) } });

  await deleteExpiredSessions(now);
  await setSessionCookie(token, expiresAt);

  return { user: toSessionUser(user, session.id) };
}

/**
 * PostgreSQL has no "delete when expired" option, so expired
 * sessions are cleared here, on each login. They are harmless meanwhile: every
 * read already refuses them. Never fails.
 */
async function deleteExpiredSessions(now: Date): Promise<void> {
  try {
    await getDb().adminSession.deleteMany({ where: { expiresAt: { lt: now } } });
  } catch (error) {
    console.error("[auth] Could not delete expired sessions:", error);
  }
}

/**
 * Logs this browser out: deletes its session row and clears the cookie. Never
 * fails: if the database is down the cookie is still cleared, and the row ends
 * on its own at `expiresAt`. Route Handlers / Server Functions only.
 */
export async function logout(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    try {
      await getDb().adminSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
    } catch (error) {
      console.error("[auth] Could not delete the session row on logout:", error);
    }
  }
  await clearSessionCookie();
}

/**
 * The logged-in admin for this request, or null. Checks the database every time,
 * so logout, deactivation and permission changes apply at once.
 *
 * React `cache()` only stops repeat lookups within one page render. It is not the
 * "use cache: private" directive, which could keep a logged-out user in the
 * browser's router cache for minutes.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = await readSessionToken();
  if (!token) return null;

  // Partial Prefetching renders pages ahead of time with the visitor's cookies, but
  // "now" (the expiry check below) and live database reads must not be fixed at that
  // moment. connection() makes everything after this line run at request time only.
  await connection();
  // One query: the session (if not expired) and its user.
  const session = await getDb().adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token), expiresAt: { gt: new Date() } },
    select: { id: true, user: { select: SESSION_USER_FIELDS } },
  });
  if (!session || !session.user.active) return null;

  return toSessionUser(session.user, session.id);
});

/**
 * Notes that the session was just used (`lastSeenAt`), at most once every 5 minutes.
 * Called by the API guards, never while rendering a page. Never fails.
 */
export async function touchSession(sessionId: string): Promise<void> {
  const now = Date.now();
  try {
    await getDb().adminSession.updateMany({
      where: { id: sessionId, lastSeenAt: { lt: new Date(now - TOUCH_EVERY_MS) } },
      data: { lastSeenAt: new Date(now) },
    });
  } catch (error) {
    console.error("[auth] Could not update lastSeenAt:", error);
  }
}

/**
 * Changes the logged-in user's own password. Needs the current password. Clears
 * "must change password", and logs out every other browser of this user (this one
 * stays logged in).
 */
export async function changeOwnPassword(user: SessionUser, raw: unknown): Promise<{ otherSessionsEnded: number }> {
  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(authFieldErrors<ChangePasswordField>(parsed.error));
  const { currentPassword, newPassword } = parsed.data;

  const limit = passwordChangeFailures.peek(user.id);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, `Too many wrong passwords. Try again in ${minutes(limit.retryAfterSec)} minutes.`);

  const db = getDb();
  const stored = await db.adminUser.findUnique({ where: { id: user.id }, select: { active: true, passwordHash: true } });
  if (!stored || !stored.active) throw ApiError.unauthorized();

  if (!(await verifyPassword(currentPassword, stored.passwordHash))) {
    passwordChangeFailures.take(user.id);
    throw ApiError.validation({ currentPassword: "Your current password is wrong." });
  }
  passwordChangeFailures.reset(user.id);

  const passwordHash = await hashPassword(newPassword);
  // Both or neither: a new password must never leave the other browsers logged in.
  const [, ended] = await db.$transaction([
    db.adminUser.update({ where: { id: user.id }, data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false } }),
    db.adminSession.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } }),
  ]);
  await recordAudit(user, { action: "account.password_change", target: { type: "staff", id: user.id, label: user.name } });
  return { otherSessionsEnded: ended.count };
}

/** The logged-in user's own details, for the account page. */
export type AccountDetails = {
  name: string;
  email: string;
  roleLabel: string;
  /** One line per section they can open. Empty for staff with no access yet. */
  access: { section: string; access: string }[];
  isAdmin: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  passwordChangedAt: Date | null;
  createdAt: Date | null;
};

/** Details for the account page. Only ever the user's own record. */
export async function getAccountDetails(user: SessionUser): Promise<AccountDetails> {
  const stored = await getDb().adminUser.findUnique({
    where: { id: user.id },
    select: { lastLoginAt: true, passwordChangedAt: true, createdAt: true },
  });
  return {
    name: user.name,
    email: user.email,
    roleLabel: user.role === "admin" ? "Admin" : "Staff",
    access: describeAccess(user),
    isAdmin: user.role === "admin",
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: stored?.lastLoginAt ?? null,
    passwordChangedAt: stored?.passwordChangedAt ?? null,
    createdAt: stored?.createdAt ?? null,
  };
}

type StoredUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: string[];
  mustChangePassword: boolean;
};

function toSessionUser(user: StoredUser, sessionId: string): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: normalizePermissions(user.permissions),
    active: true,
    mustChangePassword: user.mustChangePassword,
    sessionId,
  };
}
