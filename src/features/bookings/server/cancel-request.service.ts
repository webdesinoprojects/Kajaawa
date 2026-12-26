import "server-only";
import { z } from "zod";
import { clock } from "@/features/cab-booking/rules";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { getDb } from "@/server/db/prisma";
import { jobId } from "@/server/queue/jobs";
import { addJob } from "@/server/queue/queues";
import { ApiError } from "@/server/utils/api-error";
import { CANCEL_REASON_MAX } from "../bookings.schema";

/**
 * "Cancel booking" in My bookings (client request, 26 Dec 2026). It only asks: the request is
 * saved on the booking and the office is emailed. The booking stays confirmed and keeps its cab
 * until the office cancels it in the admin, or keeps it ("Keep the booking"), after which the
 * customer may ask again.
 */

const bodySchema = z.object({ reason: z.string().trim().max(CANCEL_REASON_MAX, `At most ${CANCEL_REASON_MAX} characters.`).default("") });

const TYPE = "cancel_request_office" as const;

/** Queues the office's email about a request. Each request has its own key, so asking again after "Keep the booking" sends again. */
export function queueCancelRequestEmail(ref: string, requestedAt: Date, replaceFinished = false): Promise<boolean> {
  const stamp = `c${requestedAt.getTime()}`;
  return addJob("emails", "send", { type: TYPE, ref, resend: stamp }, { jobId: jobId(TYPE, ref, stamp), replaceFinished });
}

/** `booking`: already checked to be this customer's. */
export async function requestCancel(booking: { ref: string; canRequestCancel: boolean; cancelRequestedAt: string | null }, customerId: string, raw: unknown): Promise<void> {
  const body = bodySchema.safeParse(raw ?? {});
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  if (booking.cancelRequestedAt) return; // Asked already (a double click): nothing more to do.
  if (!booking.canRequestCancel) throw ApiError.conflict("This booking can't be cancelled here any more. Please call or WhatsApp us.");

  const now = new Date(clock());
  const saved = await getDb().$transaction(async (tx) => {
    // Still confirmed and not asked for in the meantime.
    const { count } = await tx.booking.updateMany({
      where: { ref: booking.ref, customerId, status: "confirmed", cancelRequestedAt: null },
      data: { cancelRequestedAt: now, cancelRequestReason: body.data.reason || null },
    });
    if (!count) return false;
    const { id } = await tx.booking.findUniqueOrThrow({ where: { ref: booking.ref }, select: { id: true } });
    // "Pending" from now on: if the queue is down, the worker's sweep sends it later.
    const fresh = { status: "pending" as const, recipient: "", attempts: 0, providerId: null, sentAt: null, lastError: null };
    await tx.emailLog.upsert({ where: { bookingId_type: { bookingId: id, type: TYPE } }, create: { bookingId: id, type: TYPE, ...fresh }, update: fresh });
    return true;
  });
  if (saved) await queueCancelRequestEmail(booking.ref, now);
}
