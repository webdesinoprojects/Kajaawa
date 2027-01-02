"use client";

import { useEffect, useRef, useState } from "react";
import { newSubmissionId, startCheckout, type CheckoutResult } from "./start-checkout";

/**
 * A Pay button's busy state. It stays busy while Cashfree's page opens; when the customer
 * presses Back there, the browser may show our page exactly as it was left, so the button is
 * made usable again (client request, 31 Dec 2026: it stayed on "Opening payment…").
 */
export function usePayBusy() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return [busy, setBusy] as const;
}

/**
 * Paying from a booking form. The same details keep the same submission id, so a double click,
 * a retry after a lost answer, or Pay pressed again after coming back from Cashfree gets the same
 * booking. Changed details, or a "no" from the server (nothing was booked), get a new id: with
 * the old one the server would answer with the booking as it was before the change.
 */
export function useCheckout() {
  const [busy, setBusy] = usePayBusy();
  const attempt = useRef<{ id: string; details: string } | null>(null);

  const pay = async (body: Record<string, unknown>): Promise<CheckoutResult> => {
    setBusy(true);
    const details = JSON.stringify(body);
    if (attempt.current?.details !== details) attempt.current = { id: newSubmissionId(), details };
    const result = await startCheckout({ ...body, submissionId: attempt.current.id });
    if (result.kind === "failed") {
      if (result.newAttempt) attempt.current = null;
      setBusy(false);
    }
    return result;
  };

  return { busy, pay };
}
