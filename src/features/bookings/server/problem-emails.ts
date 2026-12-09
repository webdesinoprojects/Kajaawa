import "server-only";
import type { PaymentProblem } from "@/generated/prisma/client";
import type { EmailType } from "@/server/queue/jobs";

/**
 * The emails each kind of payment problem sends (BOOKING_AND_PAYMENT.md 7d, phase 3).
 * Its own file so the sweep and the payment code can both use it without importing each other.
 */
export const PROBLEM_EMAILS: Record<PaymentProblem, EmailType[]> = {
  late_cab_gone: ["payment_late_office", "payment_late_customer"],
  extra_payment: ["payment_extra_office", "payment_extra_customer"],
  amount_mismatch: ["payment_check_office"],
  cancelled_booking: ["payment_check_office"],
};
