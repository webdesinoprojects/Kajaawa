/**
 * The browser side of paying, shared by the cab Review sheet and the taxi package
 * form (BOOKING_AND_PAYMENT.md 7d, 7f): send what was chosen to `POST /api/bookings/`
 * (never a price), then open Cashfree's checkout in place of the page. After paying,
 * Cashfree sends the customer to `/booking/<ref>/`.
 */

type BookingReply =
  | { ok: true; data: { ref: string; status: string; payment: { sessionId: string; mode: "sandbox" | "production" } | null } }
  | { ok: false; error: { code: string; message: string; fields?: Record<string, string> } };

export type CheckoutResult =
  /** Cashfree's page is opening: leave the button busy. */
  | { kind: "redirecting" }
  /** Already paid (a repeated request): go to the booking page. */
  | { kind: "paid"; ref: string }
  | {
      kind: "failed";
      message: string;
      /** The API's field errors, by API field name. */
      fields: Record<string, string>;
      /** True when nothing was booked, so the next try needs a new submission id. */
      newAttempt: boolean;
      /** The customer isn't logged in any more (401): the form asks for the email code again. */
      needsLogin?: boolean;
    };

export const newSubmissionId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`);

const failed = (message: string, newAttempt: boolean, fields: Record<string, string> = {}): CheckoutResult => ({ kind: "failed", message, newAttempt, fields });

/**
 * `url`: `POST /api/bookings/` makes the booking; `/api/account/bookings/<ref>/pay/` is
 * "Pay now" for a booking already held (My bookings). Both answer the same way.
 */
export async function startCheckout(body: unknown, url = "/api/bookings/"): Promise<CheckoutResult> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => null)) as BookingReply | null;
    if (!res.ok || !json?.ok) {
      const error = json && !json.ok ? json.error : null;
      if (res.status === 401) return { kind: "failed", message: "Please verify your email again: we'll send you a new code.", fields: {}, newAttempt: true, needsLogin: true };
      return failed(error?.message ?? "Something went wrong. Please try again, or call us.", true, error?.fields ?? {});
    }
    const booking = json.data;
    if (!booking.payment) {
      if (booking.status === "confirmed") return { kind: "paid", ref: booking.ref };
      return failed("The time to pay for this booking ran out, so the cab was released. Press Pay to try again.", true);
    }
    const { load } = await import("@cashfreepayments/cashfree-js");
    const cashfree = await load({ mode: booking.payment.mode });
    if (!cashfree) throw new Error("Cashfree did not load");
    const result = await cashfree.checkout({ paymentSessionId: booking.payment.sessionId, redirectTarget: "_self" });
    if (result.error) return failed(`The payment page couldn't open (${result.error.message ?? "unknown error"}). Your booking is held for a few minutes: press Pay to try again.`, false);
    return { kind: "redirecting" };
  } catch {
    // The answer was lost (connection): the same id again finds the same booking.
    return failed("We couldn't reach the payment service. Check your connection and press Pay again.", false);
  }
}
