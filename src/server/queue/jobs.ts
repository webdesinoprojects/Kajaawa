import "server-only";
import type { DefaultJobOptions } from "bullmq";

/**
 * Every queue and job the site uses (BOOKING_AND_PAYMENT.md 7c). Shared by the website
 * (adds jobs) and the worker (`npm run worker`, runs them), so both agree on names and data.
 *
 * Job data holds only ids (a booking ref): the worker reads everything else fresh from
 * the database, so a job never acts on old copies of a booking.
 */

/** Emails the worker sends. Matches the `EmailType` enum in prisma/schema.prisma. */
export type EmailType =
  | "booking_confirmed_customer"
  | "booking_new_office"
  | "payment_late_office"
  | "payment_late_customer"
  | "payment_extra_office"
  | "payment_extra_customer"
  | "payment_check_office"
  | "cancel_request_office";

/** Job name → job data, per queue. */
export type JobsByQueue = {
  emails: {
    /** `resend`: set when the office presses "Send again", and for each cancel request (a new email with its own Resend key). */
    send: { type: EmailType; ref: string; resend?: string };
    /** Health check: `npm run queue:check`. */
    ping: { sentAt: string };
  };
  bookings: {
    /** Runs at the booking's `holdUntil`: unpaid → expired. Phase 4. */
    "expire-hold": { ref: string };
    /** Every 5 minutes: expire old holds, re-queue missing emails. Phase 4. */
    sweep: Record<string, never>;
    /** Health check: `npm run queue:check`. */
    ping: { sentAt: string };
  };
};

export type QueueName = keyof JobsByQueue;
export type JobName<Q extends QueueName> = Extract<keyof JobsByQueue[Q], string>;
export type JobData<Q extends QueueName, N extends JobName<Q>> = JobsByQueue[Q][N];

export const QUEUE_NAMES = ["emails", "bookings"] as const satisfies readonly QueueName[];

const DAY_SECONDS = 24 * 60 * 60;

/**
 * Decided 8 Dec 2026: finished jobs stay 1 day, failed ones 30 days (so someone can see
 * why). The database (`EmailLog`, bookings) keeps the real history.
 */
const KEEP_JOBS = {
  removeOnComplete: { age: DAY_SECONDS },
  removeOnFail: { age: 30 * DAY_SECONDS },
} satisfies DefaultJobOptions;

export const DEFAULT_JOB_OPTIONS: Record<QueueName, DefaultJobOptions> = {
  // 5 tries: 1, 2, 4, 8 minutes apart, then "failed".
  emails: { ...KEEP_JOBS, attempts: 5, backoff: { type: "exponential", delay: 60_000 } },
  // Expiry and the sweep are safe to repeat; a few quick retries are enough.
  bookings: { ...KEEP_JOBS, attempts: 3, backoff: { type: "exponential", delay: 10_000 } },
};

/**
 * Job ids make a repeated add a no-op (same webhook three times → one email).
 * BullMQ refuses ":" in custom ids, so the parts are joined with ".".
 */
export function jobId(...parts: string[]): string {
  return parts.join(".");
}
