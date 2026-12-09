import { handleCashfreeWebhook } from "@/features/bookings/server/cashfree-webhook";

/**
 * Cashfree's payment webhook (BOOKING_AND_PAYMENT.md 7d). Cashfree posts here for every
 * payment event; the address goes with each order (`notify_url`). The signature is checked
 * against the raw body, so this route reads the body itself (no JSON helper first).
 */
export async function POST(request: Request): Promise<Response> {
  const { status, body } = await handleCashfreeWebhook(request);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
