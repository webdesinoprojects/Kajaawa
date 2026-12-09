import "server-only";

/**
 * A booking holds its cab while it is confirmed, or pending and still inside its hold.
 * Its own file: the booking, payment and sweep code all use it without importing each other.
 */
export const holdingAt = (now: Date) => ({ OR: [{ status: "confirmed" as const }, { status: "pending_payment" as const, holdUntil: { gt: now } }] });
