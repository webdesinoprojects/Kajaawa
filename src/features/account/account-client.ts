/**
 * Browser side of the customer login (CUSTOMER_ACCOUNTS.md): who is logged in, send a
 * code, check it, log out. The content pages are static, so the login state is only
 * ever read here, after the page loads, from `GET /api/account/me/`.
 *
 * One request per page load: every caller shares it. Logging in or out tells every
 * listener (the header button, the account page) through `onAccountChange`.
 */
import { ACCOUNT_API } from "@/config/account";
import type { CustomerView } from "./account.schema";
import type { AccountBookingCard, AccountBookingDetail } from "./account-bookings.types";

type ApiReply<T> = { ok: true; message: string; data?: T } | { ok: false; error: { code: string; message: string; fields?: Record<string, string> } };

/** A failed request, with the server's message and per-field messages. */
export class AccountRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new AccountRequestError("No connection. Check your internet and try again.", 0);
  }
  const body = (await res.json().catch(() => null)) as ApiReply<T> | null;
  if (!body) throw new AccountRequestError("Something went wrong. Please try again.", res.status);
  if (!body.ok) throw new AccountRequestError(body.error.message, res.status, body.error.fields);
  return body.data as T;
}

const post = <T>(url: string, body: unknown) => call<T>(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

let current: Promise<CustomerView | null> | null = null;
const listeners = new Set<(customer: CustomerView | null) => void>();

/** Waits before asking again who is logged in, when the check itself failed. */
const RETRY_AFTER_MS = [500, 1500, 3000];

/**
 * Asks who is logged in. No connection or a server error is asked again a few times: a phone
 * reopening the page before its internet is back looked logged out, and was sent to the login
 * page while its 30-day login was still good (client report, 24 Dec 2026).
 */
async function askWhoIsLoggedIn(): Promise<CustomerView | null> {
  for (let attempt = 0; ; attempt++) {
    try {
      return (await call<{ customer: CustomerView | null }>(ACCOUNT_API.me)).customer;
    } catch (e) {
      const wait = RETRY_AFTER_MS[attempt];
      const temporary = e instanceof AccountRequestError && (e.status === 0 || e.status >= 500);
      if (!temporary || wait === undefined) throw e;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** The logged-in customer, or null. Asked once per page load; a check that keeps failing counts as logged out. */
export function getCurrentCustomer(): Promise<CustomerView | null> {
  current ??= askWhoIsLoggedIn()
    .catch(() => {
      current = null; // ask again next time
      return null;
    });
  return current;
}

/** Calls `listener` whenever this tab logs in or out. Returns the unsubscribe function. */
export function onAccountChange(listener: (customer: CustomerView | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function announce(customer: CustomerView | null) {
  current = Promise.resolve(customer);
  for (const listener of listeners) listener(customer);
}

export type CodeSent = { email: string; validMinutes: number; resendAfterSeconds: number };

export function sendLoginCode(email: string): Promise<CodeSent> {
  return post<CodeSent>(ACCOUNT_API.sendCode, { email });
}

export async function verifyLoginCode(email: string, code: string): Promise<CustomerView> {
  const { customer } = await post<{ customer: CustomerView; isNew: boolean }>(ACCOUNT_API.verifyCode, { email, code });
  announce(customer);
  return customer;
}

/** The logged-in customer's bookings (`GET /api/account/bookings/`). A 401 also tells every listener. */
export async function fetchMyBookings(): Promise<AccountBookingCard[]> {
  try {
    return (await call<{ bookings: AccountBookingCard[] }>(ACCOUNT_API.bookings)).bookings;
  } catch (e) {
    if (e instanceof AccountRequestError && e.status === 401) announce(null);
    throw e;
  }
}

/** One of the customer's own bookings in full. A 401 also tells every listener. */
export async function fetchMyBooking(ref: string): Promise<AccountBookingDetail> {
  try {
    return (await call<{ booking: AccountBookingDetail }>(`${ACCOUNT_API.bookings}${encodeURIComponent(ref)}/`)).booking;
  } catch (e) {
    if (e instanceof AccountRequestError && e.status === 401) announce(null);
    throw e;
  }
}

/** Asks the office to cancel a booking (nothing is cancelled yet). Gives the booking as it is now. */
export async function askToCancel(ref: string, reason: string): Promise<AccountBookingDetail> {
  try {
    return (await post<{ booking: AccountBookingDetail }>(`${ACCOUNT_API.bookings}${encodeURIComponent(ref)}/cancel-request/`, { reason })).booking;
  } catch (e) {
    if (e instanceof AccountRequestError && e.status === 401) announce(null);
    throw e;
  }
}

/** Saves "My details"; the header and forms hear the new name. */
export async function saveMyDetails(details: { name: string; phone: string }): Promise<CustomerView> {
  const { customer } = await call<{ customer: CustomerView }>(ACCOUNT_API.me, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(details) });
  announce(customer);
  return customer;
}

export async function logoutCustomer(): Promise<void> {
  await post(ACCOUNT_API.logout, {});
  announce(null);
}

/**
 * This tab is no longer logged in (the server said so, e.g. the login ran out while the
 * booking form was open): every listener shows the logged-out state again.
 */
export function forgetCustomer(): void {
  announce(null);
}

/** "Priya Sharma" → "Priya"; no name yet → the part of the email before "@". */
export function firstName(customer: CustomerView): string {
  return (customer.name?.trim().split(/\s+/)[0] || customer.email.split("@")[0] || "").slice(0, 20);
}

/**
 * Where to go after logging in: a page on this site only (never another website), and
 * never back to the login page itself.
 */
export function safeNextPath(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (raw.startsWith("/account/login")) return fallback;
  return raw;
}
