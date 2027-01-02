import { newSubmissionId } from "@/features/bookings/start-checkout";
import type { EnquiryField } from "./enquiry.schema";
import type { EnquiryResponse } from "./enquiry.types";

/**
 * Sends a query from a booking form, for a date that can't be booked online (client request,
 * 31 Dec 2026): what the customer already typed there goes to the same place as the query form
 * (Admin → Enquiries and the office's email), so nothing is typed twice.
 */
export type TourQuery = { tourSlug: string; name: string; email: string; phone: string; travelDate: string; adults: number; children: number; message: string };
export type QueryResult = { ok: true } | { ok: false; message: string; fields: Partial<Record<EnquiryField, string>> };

/** `openedAt`: when the form appeared (the server drops queries sent faster than a person can type).
 * The same details keep one id, so a double click or a retry after a lost answer is one query. */
let last: { id: string; details: string } | null = null;

export async function sendQuery(query: TourQuery, openedAt: number): Promise<QueryResult> {
  const details = JSON.stringify(query);
  if (last?.details !== details) last = { id: newSubmissionId(), details };
  try {
    const res = await fetch("/api/enquiry/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...query, submissionId: last.id, elapsedMs: Date.now() - openedAt }),
      signal: AbortSignal.timeout(15_000),
    });
    const reply = (await res.json()) as EnquiryResponse;
    return reply.ok ? { ok: true } : { ok: false, message: reply.error.message, fields: (reply.error.fields ?? {}) as Partial<Record<EnquiryField, string>> };
  } catch {
    return { ok: false, message: "We couldn't confirm your query was sent. Check your connection and try again: it won't be sent twice.", fields: {} };
  }
}
