import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getCashfreeEnv } from "@/config/server-env";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { parseCashfreeJson, type CashfreePaymentStatus } from "@/server/payments/cashfree";
import { recordPayment } from "./payments.service";

/**
 * Cashfree's webhook (`POST /api/payments/cashfree/webhook/`, BOOKING_AND_PAYMENT.md 7d,
 * phase 3). The only way a payment confirms a booking without the server asking Cashfree.
 *
 * 1. The body is read as raw text: the signature is over the exact bytes Cashfree sent.
 * 2. Signature: Base64(HMAC-SHA256(timestamp + body, secret key)), compared in constant time.
 * 3. Timestamp: refused when far from now, so an old captured webhook can't be replayed.
 * 4. Every webhook is stored (`webhook_events`) under Cashfree's idempotency key; one that
 *    was already handled is answered "duplicate" and nothing changes.
 * 5. The payment is handed to `recordPayment()`, which checks order, amount and currency.
 *
 * Answers: 200 when handled or ignored on purpose; 401 for a bad signature or timestamp
 * (logged, nothing changes); 500 when handling failed, so Cashfree tries again later.
 */

/** Bigger than any real Cashfree webhook. */
const MAX_BODY_BYTES = 64 * 1024;
/** How far the timestamp may be from now. Covers Cashfree's retries if they keep the first timestamp. */
const MAX_AGE_MS = 60 * 60_000;
const MAX_FUTURE_MS = 5 * 60_000;

export type WebhookAnswer = { status: number; body: { ok: boolean; result: string } };

const answer = (status: number, result: string): WebhookAnswer => ({ status, body: { ok: status < 300, result } });

/** Payment events we act on. Cashfree's pages show the type with and without "_WEBHOOK". */
const PAYMENT_EVENTS = new Set(["PAYMENT_SUCCESS", "PAYMENT_FAILED", "PAYMENT_USER_DROPPED"]);

function sign(secret: string, payload: string): Buffer {
  return Buffer.from(createHmac("sha256", secret).update(payload, "utf8").digest("base64"), "utf8");
}

/**
 * Cashfree's code samples join timestamp and body directly; one page writes a dot between
 * them. Either is only possible with our secret key; which one matched is logged.
 */
function verify(secret: string, timestamp: string, body: string, signature: string): "direct" | "dot" | null {
  const given = Buffer.from(signature, "utf8");
  for (const [form, payload] of [["direct", timestamp + body], ["dot", `${timestamp}.${body}`]] as const) {
    const expected = sign(secret, payload);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return form;
  }
  return null;
}

/** Cashfree sends milliseconds; seconds are accepted too. */
function timestampMs(value: string): number | null {
  if (!/^\d{9,14}$/.test(value)) return null;
  const n = Number(value);
  return n < 1e12 ? n * 1000 : n;
}

type Payload = {
  type?: string;
  data?: {
    order?: { order_id?: string; order_amount?: number | string };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number | string;
      payment_currency?: string;
      payment_group?: string;
      payment_time?: string;
      bank_reference?: string;
      payment_message?: string;
    };
  };
};

export async function handleCashfreeWebhook(request: Request): Promise<WebhookAnswer> {
  const env = getCashfreeEnv();
  // Not set up: 503, so Cashfree keeps the event and tries again once it is.
  if (!env) return answer(503, "payments not set up");

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return answer(413, "too large");
  const body = await request.text();
  if (Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) return answer(413, "too large");

  const signature = request.headers.get("x-webhook-signature")?.trim() ?? "";
  const timestamp = request.headers.get("x-webhook-timestamp")?.trim() ?? "";
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const db = getDb();

  // ---- 1. Signature and timestamp ----
  const ts = timestampMs(timestamp);
  const form = signature && ts !== null ? verify(env.CASHFREE_SECRET_KEY, timestamp, body, signature) : null;
  const age = ts === null ? Infinity : Date.now() - ts;
  const problem = !form ? "bad signature" : age > MAX_AGE_MS || age < -MAX_FUTURE_MS ? "timestamp too old or in the future" : null;
  if (problem) {
    // Kept for debugging (shortened: a flood of fakes can't fill the database), never acted on.
    await db.webhookEvent
      .create({ data: { eventKey: `rejected:${bodyHash}`, verified: false, body: body.slice(0, 2000), result: problem, processedAt: new Date() } })
      .catch((error: unknown) => {
        if (!isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw error;
      });
    console.warn(`[payments] Webhook refused: ${problem}.`);
    return answer(401, problem);
  }

  // ---- 2. Store once ----
  let payload: Payload;
  try {
    payload = parseCashfreeJson<Payload>(body);
  } catch {
    return answer(400, "body is not JSON");
  }
  const type = (payload.type ?? "").replace(/_WEBHOOK$/, "");
  const order = payload.data?.order;
  const pay = payload.data?.payment;
  const cfPaymentId = pay?.cf_payment_id !== undefined ? String(pay.cf_payment_id) : null;
  const eventKey = (request.headers.get("x-idempotency-key")?.trim() || `sha256:${bodyHash}`).slice(0, 128);

  let event: { id: string; processedAt: Date | null };
  try {
    event = await db.webhookEvent.create({
      data: { eventKey, type: payload.type?.slice(0, 60) ?? null, orderId: order?.order_id?.slice(0, 45) ?? null, cfPaymentId: cfPaymentId?.slice(0, 40) ?? null, verified: true, body },
      select: { id: true, processedAt: true },
    });
  } catch (error) {
    if (!isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw error;
    event = await db.webhookEvent.findUniqueOrThrow({ where: { eventKey }, select: { id: true, processedAt: true } });
    if (event.processedAt) return answer(200, "duplicate");
    // Stored before but not finished (the server stopped halfway): handle it now.
  }

  // ---- 3. Act ----
  let result: string;
  try {
    if (!PAYMENT_EVENTS.has(type)) {
      result = `ignored ${payload.type ?? "(no type)"}`;
    } else if (!order?.order_id || !cfPaymentId || !pay?.payment_status) {
      result = "payment event without order id, payment id or status";
    } else {
      result = await recordPayment({
        orderId: order.order_id,
        cfPaymentId,
        status: pay.payment_status as CashfreePaymentStatus,
        amount: Number(pay.payment_amount),
        orderAmount: order.order_amount !== undefined ? Number(order.order_amount) : null,
        currency: pay.payment_currency ?? "",
        method: pay.payment_group ?? null,
        bankReference: pay.bank_reference ?? null,
        message: pay.payment_message ?? null,
        time: pay.payment_time ?? null,
        raw: payload,
      });
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[payments] Webhook ${eventKey} failed; Cashfree will retry:`, error);
    await db.webhookEvent.update({ where: { id: event.id }, data: { result: `error: ${reason}`.slice(0, 500) } });
    return answer(500, "error; retry later");
  }

  if (form === "dot") result += " (signature joined with a dot)";
  await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: new Date(), result: result.slice(0, 500) } });
  console.info(`[payments] Webhook ${payload.type ?? ""}: ${result}`);
  return answer(200, result);
}
