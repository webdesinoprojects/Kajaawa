import "server-only";
import { createHash } from "node:crypto";
import { getCashfreeEnv, type CashfreeEnv } from "@/config/server-env";

/**
 * The Cashfree Payment Gateway API, with plain `fetch` (decided 8 Dec 2026): only the
 * calls this site needs, so everything sent is visible here (BOOKING_AND_PAYMENT.md 7d).
 *
 * The API version is pinned: Cashfree changes field shapes between versions, and a new
 * version is taken on purpose, after reading its changes, by changing API_VERSION.
 * Field names checked against the 2026-01-01 reference on 8 Dec 2026.
 *
 * The secret key goes only into the request header. It is never logged, never put in an
 * error message and never sent to the browser.
 */
export const API_VERSION = "2026-01-01";

const BASE_URL: Record<CashfreeEnv["CASHFREE_ENV"], string> = {
  sandbox: "https://sandbox.cashfree.com/pg",
  production: "https://api.cashfree.com/pg",
};

/** Give up waiting for Cashfree after this long (a booking request is waiting on it). */
const TIMEOUT_MS = 10_000;

/** Cashfree answered with an error, or could not be reached. `status` 0 = no answer. */
export class CashfreeError extends Error {
  constructor(
    readonly status: number,
    /** Cashfree's error code, e.g. "order_already_exists", or "timeout" / "network". */
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CashfreeError";
  }
}

/** Thrown when CASHFREE_* is not set (see `getCashfreeEnv()`). */
export class CashfreeOffError extends Error {
  constructor() {
    super("Online payment is off: CASHFREE_APP_ID, CASHFREE_SECRET_KEY or CASHFREE_ENV is missing or wrong.");
    this.name = "CashfreeOffError";
  }
}

export const isCashfreeOn = () => getCashfreeEnv() !== null;

/** Cashfree ids that can be longer than a JavaScript number holds exactly. */
const ID_KEYS = new Set(["cf_payment_id", "cf_order_id", "cf_refund_id"]);

/**
 * JSON.parse for anything from Cashfree (API answers and webhooks). Cashfree sometimes
 * sends ids as bare numbers, e.g. "cf_payment_id": 1483885136986949120, which is longer
 * than a JavaScript number holds: a plain parse turns it into …949000, a different
 * payment. Found with a real sandbox payment on 8 Dec 2026. Ids are kept as the exact text.
 */
export function parseCashfreeJson<T = unknown>(text: string): T {
  return JSON.parse(text, function (key, value, context?: { source?: string }) {
    if (ID_KEYS.has(key) && typeof value === "number") {
      const source = context?.source;
      if (!source) throw new Error(`Can't read ${key} exactly (this Node.js version has no JSON source text).`);
      return source;
    }
    return value;
  }) as T;
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const env = getCashfreeEnv();
  if (!env) throw new CashfreeOffError();

  let res: Response;
  try {
    res = await fetch(`${BASE_URL[env.CASHFREE_ENV]}${path}`, {
      method,
      headers: {
        "x-client-id": env.CASHFREE_APP_ID,
        "x-client-secret": env.CASHFREE_SECRET_KEY,
        "x-api-version": API_VERSION,
        accept: "application/json",
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(idempotencyKey ? { "x-idempotency-key": idempotencyKey } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new CashfreeError(0, timedOut ? "timeout" : "network", timedOut ? `Cashfree did not answer within ${TIMEOUT_MS / 1000} s` : `Could not reach Cashfree: ${err instanceof Error ? err.message : String(err)}`);
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? parseCashfreeJson(text) : null;
  } catch {
    // Not JSON (a proxy error page): reported below with the status only.
  }
  if (!res.ok) {
    const e = (data ?? {}) as { code?: string; message?: string; type?: string };
    throw new CashfreeError(res.status, e.code ?? e.type ?? `http_${res.status}`, e.message ?? `Cashfree answered ${res.status}`);
  }
  return data as T;
}

// ---- Orders ----------------------------------------------------------------

/** Cashfree's order states. PAID = one successful payment; EXPIRED = can't be paid any more. */
export type CashfreeOrderStatus = "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED";

export type CashfreeOrder = {
  cf_order_id: string;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: CashfreeOrderStatus;
  /** Opens Cashfree's checkout in the browser. */
  payment_session_id: string;
  order_expiry_time: string;
};

export type CreateOrderInput = {
  /** Our booking ref (3–45 characters: letters, digits, "-" and "_"). */
  orderId: string;
  /** Rupees, at least 1. */
  amount: number;
  customer: { id: string; name: string; email: string; phone: string };
  /** Where Cashfree sends the customer back (GET), whatever the outcome. */
  returnUrl: string;
  /** Our webhook (https only). */
  notifyUrl?: string;
  /** No payments after this. */
  expiresAt: Date;
  note?: string;
};

/** The same text always gives the same UUID (Cashfree wants its idempotency keys as UUIDs). */
function stableUuid(text: string): string {
  const h = createHash("sha256").update(text).digest("hex");
  // Shaped as a version 5 (name-based) UUID: 8-4-4-4-12, with the version and variant bits set.
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** "2026-12-08T21:15:00+05:30": India time, which Cashfree shows in its dashboard. */
function indiaIso(d: Date): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return `${ist.toISOString().slice(0, 19)}+05:30`;
}

/**
 * Creates an order. The same `orderId` twice → CashfreeError 409 "order_already_exists"
 * (the caller then reads the existing order with `getOrder`).
 */
export function createOrder(input: CreateOrderInput): Promise<CashfreeOrder> {
  return request<CashfreeOrder>(
    "POST",
    "/orders",
    {
      order_id: input.orderId,
      order_amount: input.amount,
      order_currency: "INR",
      customer_details: {
        customer_id: input.customer.id,
        customer_name: input.customer.name,
        customer_email: input.customer.email,
        customer_phone: input.customer.phone,
      },
      order_meta: { return_url: input.returnUrl, ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}) },
      order_expiry_time: indiaIso(input.expiresAt),
      ...(input.note ? { order_note: input.note } : {}),
    },
    // Same booking, same key: a retried create can't make a second order.
    stableUuid(`order:${input.orderId}`),
  );
}

export function getOrder(orderId: string): Promise<CashfreeOrder> {
  return request<CashfreeOrder>("GET", `/orders/${encodeURIComponent(orderId)}`);
}

// ---- Payments --------------------------------------------------------------

export type CashfreePaymentStatus = "SUCCESS" | "NOT_ATTEMPTED" | "FAILED" | "USER_DROPPED" | "VOID" | "CANCELLED" | "PENDING";

export type CashfreePayment = {
  /** Always text here (see parseCashfreeJson), even when Cashfree sends a bare number. */
  cf_payment_id: string;
  order_id: string;
  /** What the order asked for. `payment_amount` is more when the customer pays Cashfree's fee. */
  order_amount?: number;
  payment_amount: number;
  payment_currency: string;
  payment_status: CashfreePaymentStatus;
  /** "upi", "credit_card", "net_banking", … */
  payment_group?: string;
  payment_time?: string;
  payment_completion_time?: string;
  bank_reference?: string;
  payment_message?: string;
};

/** Every payment attempt on an order (empty when nobody tried to pay yet). */
export function getOrderPayments(orderId: string): Promise<CashfreePayment[]> {
  return request<CashfreePayment[]>("GET", `/orders/${encodeURIComponent(orderId)}/payments`);
}
