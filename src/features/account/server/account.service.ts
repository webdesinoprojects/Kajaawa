import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { cache } from "react";
import { LOGIN_CODE } from "@/config/account";
import {
  clearCustomerCookie,
  createSessionToken,
  customerSessionExpiry,
  hashSessionToken,
  readCustomerToken,
  setCustomerCookie,
} from "@/server/auth/customer-session";
import { getDb } from "@/server/db/prisma";
import { sendEmail } from "@/server/email/send-email";
import { loginCodeEmail, type LoginCodeContact } from "@/server/email/templates/login-code";
import { linkGuestBookings } from "./account-bookings.service";
import { getContact } from "@/features/settings/server/settings.service";
import { ApiError } from "@/server/utils/api-error";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { accountFieldErrors, detailsSchema, sendCodeSchema, verifyCodeSchema, type CustomerView, type DetailsField, type VerifyCodeField } from "../account.schema";

/**
 * Customer login by email code (CUSTOMER_ACCOUNTS.md, Phase 1).
 *
 * 1. `sendLoginCode`: makes a 6-digit code, keeps only its hash in `email_otps`, emails it.
 *    A newer code ends the older ones. Limits: one code a minute and 5 an hour per email
 *    (counted in the database, so a restart doesn't reset them), and 20 an hour per IP.
 * 2. `verifyLoginCode`: the right code, within 10 minutes, before 5 wrong tries, logs the
 *    browser in for 30 days. The account is made the first time an email is verified.
 *
 * Fails by throwing ApiError; the route's withErrorHandler turns it into the standard reply.
 */

export type RequestMeta = { ip: string; userAgent: string | null };

/** The logged-in customer, as the rest of the app sees it. */
export type SessionCustomer = CustomerView & { id: string; sessionId: string };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Codes sent from one IP: 20 an hour (any emails). */
const codesPerIp = createRateLimiter("customer-code-ip", { windowMs: HOUR, max: 20 });
/** Codes checked from one IP: 30 every 15 minutes (any emails), so nobody guesses across many codes. */
const checksPerIp = createRateLimiter("customer-verify-ip", { windowMs: 15 * MINUTE, max: 30 });

const CUSTOMER_FIELDS = { id: true, email: true, name: true, phone: true } as const;

/** The code is tied to its own row (email + expiry), so the same code in two rows hashes differently. */
function hashCode(email: string, expiresAt: Date, code: string): string {
  return createHash("sha256").update(`otp:${email}:${expiresAt.toISOString()}:${code}`).digest("hex");
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

const inMinutes = (seconds: number) => {
  const m = Math.max(1, Math.ceil(seconds / 60));
  return m === 1 ? "a minute" : `${m} minutes`;
};

/**
 * Sends a login code to the email. The reply is the same whether or not an account
 * exists (anyone may make one, so there is nothing to hide, but it keeps it simple).
 */
export async function sendLoginCode(raw: unknown, meta: RequestMeta): Promise<{ email: string; validMinutes: number; resendAfterSeconds: number }> {
  const parsed = sendCodeSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(accountFieldErrors<"email">(parsed.error));
  const { email } = parsed.data;

  const byIp = codesPerIp.take(meta.ip);
  if (!byIp.allowed) throw ApiError.rateLimited(byIp.retryAfterSec, `Too many codes asked for. Try again in ${inMinutes(byIp.retryAfterSec)}.`);

  const db = getDb();
  const now = new Date();
  const recent = await db.emailOtp.findMany({
    where: { email, createdAt: { gt: new Date(now.getTime() - HOUR) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  const newest = recent[0];
  if (newest) {
    const wait = Math.ceil((newest.createdAt.getTime() + LOGIN_CODE.resendAfterSeconds * 1000 - now.getTime()) / 1000);
    if (wait > 0) throw ApiError.rateLimited(wait, `A code was just sent. You can ask for a new one in ${wait} seconds.`);
  }
  if (recent.length >= LOGIN_CODE.maxPerHour) {
    const oldest = recent[recent.length - 1]!;
    const wait = Math.ceil((oldest.createdAt.getTime() + HOUR - now.getTime()) / 1000);
    throw ApiError.rateLimited(wait, `Too many codes sent to this email. Try again in ${inMinutes(wait)}.`);
  }

  const code = String(randomInt(0, 10 ** LOGIN_CODE.length)).padStart(LOGIN_CODE.length, "0");
  const expiresAt = new Date(now.getTime() + LOGIN_CODE.validMinutes * MINUTE);

  // A newer code ends the older ones, so only the code in the latest email works.
  const [, otp] = await db.$transaction([
    db.emailOtp.updateMany({ where: { email, usedAt: null }, data: { usedAt: now } }),
    db.emailOtp.create({
      data: { email, codeHash: hashCode(email, expiresAt, code), expiresAt, createdAt: now, ip: meta.ip.slice(0, 64) },
      select: { id: true },
    }),
  ]);

  // A login code goes out at once through Resend, not the BullMQ queue: a customer waiting on
  // the booking form can't wait for the worker, and a stopped worker must not stop logins.
  const sent = await sendEmail({ to: email, ...loginCodeEmail(code, await officeContact()) });
  if (sent.status !== "sent") {
    // Never let a code nobody received stay usable.
    await db.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    if (sent.status === "skipped") console.error("[account] Login code not sent: email is not set up (RESEND_API_KEY / EMAIL_FROM).");
    throw ApiError.serviceUnavailable("We couldn't send the code just now. Please try again in a minute.");
  }

  await deleteOldCodes(now);
  return { email, validMinutes: LOGIN_CODE.validMinutes, resendAfterSeconds: LOGIN_CODE.resendAfterSeconds };
}

/**
 * Checks the code and logs this browser in: makes the account the first time, saves a
 * session and sets the cookie. Route Handlers / Server Functions only.
 */
export async function verifyLoginCode(raw: unknown, meta: RequestMeta): Promise<{ customer: CustomerView; isNew: boolean }> {
  const parsed = verifyCodeSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(accountFieldErrors<VerifyCodeField>(parsed.error));
  const { email, code } = parsed.data;

  const byIp = checksPerIp.take(meta.ip);
  if (!byIp.allowed) throw ApiError.rateLimited(byIp.retryAfterSec, `Too many tries. Try again in ${inMinutes(byIp.retryAfterSec)}.`);

  const db = getDb();
  const now = new Date();
  const otp = await db.emailOtp.findFirst({
    where: { email, usedAt: null, expiresAt: { gt: now }, attempts: { lt: LOGIN_CODE.maxAttempts } },
    orderBy: { createdAt: "desc" },
    select: { id: true, codeHash: true, expiresAt: true, attempts: true },
  });
  const noCode = () => ApiError.validation({ code: "This code has expired. Ask for a new one." });
  if (!otp) throw noCode();

  if (!sameHash(otp.codeHash, hashCode(email, otp.expiresAt, code))) {
    // Counted in the database, guarded by the limit, so two tries at once can't both slip past it.
    const counted = await db.emailOtp.updateMany({
      where: { id: otp.id, usedAt: null, attempts: { lt: LOGIN_CODE.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    const left = LOGIN_CODE.maxAttempts - (otp.attempts + 1);
    if (counted.count === 0 || left <= 0) throw ApiError.validation({ code: "Too many wrong codes. Ask for a new one." });
    throw ApiError.validation({ code: `That code is wrong. ${left} ${left === 1 ? "try" : "tries"} left.` });
  }

  const { token, tokenHash } = createSessionToken();
  const expiresAt = customerSessionExpiry(now);
  const result = await db.$transaction(async (tx) => {
    // Used once: if another request used it a moment ago, this one gets nothing.
    const used = await tx.emailOtp.updateMany({ where: { id: otp.id, usedAt: null }, data: { usedAt: now } });
    if (used.count === 0) return null;
    const existing = await tx.customer.findUnique({ where: { email }, select: { id: true } });
    const customer = existing
      ? await tx.customer.update({ where: { id: existing.id }, data: { lastLoginAt: now }, select: CUSTOMER_FIELDS })
      : await tx.customer.create({ data: { email, lastLoginAt: now }, select: CUSTOMER_FIELDS });
    await tx.customerSession.create({
      data: {
        tokenHash,
        customerId: customer.id,
        expiresAt,
        lastSeenAt: now,
        ip: meta.ip.slice(0, 64),
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
      },
    });
    return { customer, isNew: !existing };
  });
  if (!result) throw noCode();
  // Guest bookings made with this email before accounts existed join the account (decided 10 Dec 2026).
  await linkGuestBookings(result.customer);
  const lastBooking = await lastBookingContact(result.customer.id);

  // Logging in again from the same browser: end its previous session instead of leaving it to expire.
  const previous = await readCustomerToken();
  if (previous) await db.customerSession.deleteMany({ where: { tokenHash: hashSessionToken(previous) } });
  await deleteExpiredSessions(now);
  await setCustomerCookie(token, expiresAt);

  return { customer: { ...toView(result.customer), lastBooking }, isNew: result.isNew };
}

/**
 * The logged-in customer for this request, or null. Checks the database every time, so
 * a logout applies at once. React `cache()` only stops repeat lookups within one render.
 */
export const getCustomer = cache(async (): Promise<SessionCustomer | null> => {
  const token = await readCustomerToken();
  if (!token) return null;
  // "Now" (the expiry check) and the database read must happen at request time.
  await connection();
  const session = await getDb().customerSession.findUnique({
    where: { tokenHash: hashSessionToken(token), expiresAt: { gt: new Date() } },
    select: { id: true, customer: { select: CUSTOMER_FIELDS } },
  });
  if (!session) return null;
  return { ...toView(session.customer), id: session.customer.id, sessionId: session.id };
});

/**
 * Logs this browser out: deletes its session row and clears the cookie. Never fails:
 * with the database down the cookie is still cleared.
 */
export async function logoutCustomer(): Promise<void> {
  const token = await readCustomerToken();
  if (token) {
    try {
      await getDb().customerSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
    } catch (error) {
      console.error("[account] Could not delete the session row on logout:", error);
    }
  }
  await clearCustomerCookie();
}

/**
 * Saves "My details" (Phase 6): the customer's own name and phone, never their email. Not
 * copied into bookings (each booking keeps what was typed for it).
 */
export async function updateCustomerDetails(customer: SessionCustomer, raw: unknown): Promise<CustomerView> {
  const parsed = detailsSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(accountFieldErrors<DetailsField>(parsed.error));
  const { name, phone } = parsed.data;
  const saved = await getDb().customer.update({ where: { id: customer.id }, data: { name, phone: phone || null }, select: CUSTOMER_FIELDS });
  return { ...toView(saved), lastBooking: await lastBookingContact(customer.id) };
}

/** Name and phone from the customer's newest booking, for the next booking form. Never fails. */
export async function lastBookingContact(customerId: string): Promise<{ name: string; phone: string } | null> {
  try {
    return await getDb().booking.findFirst({ where: { customerId }, orderBy: { createdAt: "desc" }, select: { name: true, phone: true } });
  } catch (error) {
    console.error("[account] Could not read the last booking's contact:", error);
    return null;
  }
}

/** The office's numbers for the code email's help line. A settings problem never stops the code. */
async function officeContact(): Promise<LoginCodeContact | null> {
  try {
    const { phone, whatsapp } = (await getContact()).details;
    return phone && whatsapp ? { phone, whatsapp } : null;
  } catch (error) {
    console.error("[account] Could not read the office contact for the code email:", error);
    return null;
  }
}

function toView(customer:{ email: string; name: string | null; phone: string | null }): CustomerView {
  return { email: customer.email, name: customer.name, phone: customer.phone };
}

/** Codes are only needed for an hour (the "5 an hour" count); delete them after a day. Never fails. */
async function deleteOldCodes(now: Date): Promise<void> {
  try {
    await getDb().emailOtp.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 24 * HOUR) } } });
  } catch (error) {
    console.error("[account] Could not delete old login codes:", error);
  }
}

/** Expired sessions are refused on read; they are deleted here, on each login. Never fails. */
async function deleteExpiredSessions(now: Date): Promise<void> {
  try {
    await getDb().customerSession.deleteMany({ where: { expiresAt: { lt: now } } });
  } catch (error) {
    console.error("[account] Could not delete expired sessions:", error);
  }
}
