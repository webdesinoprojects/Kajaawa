import "server-only";
import { after } from "next/server";
import { getContact } from "@/features/settings/server/settings.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import { isUuid } from "@/server/db/ids";
import { containsAny, pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { notifyAdmin } from "@/server/email/send-email";
import { cabEnquiryEmail } from "@/server/email/templates/cab-enquiry";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { formSubmissionLimit, MIN_FILL_MS } from "@/server/utils/rate-limit";
import { isDatabaseDown } from "@/server/utils/with-error-handler";
import { ENQUIRY_STATUS_LIST, enquiryAdminErrors, updateEnquiryAdminSchema, type EnquiryStatus } from "@/features/enquiry/enquiry-admin.schema";
import { cabFieldErrors, makeCabEnquirySchema } from "../cabs.schema";
import { getCabForm } from "./cab-pages.service";
import type { AdminCabEnquiry } from "../cabs.types";

const SENT_MESSAGE = "Thank you for your message. It has been sent.";
const phoneFallback = async () => `Please WhatsApp or call us on ${(await getContact()).call.value}.`;

/**
 * The same rules the form uses in the browser, with today's drop-down options (from the
 * database, `cabs.form`). Throws "can't save" (503) if they can't be read.
 */
async function enquirySchema() {
  let form;
  try {
    form = await getCabForm();
  } catch (error) {
    throw await cannotSave(error);
  }
  return makeCabEnquirySchema({
    locations: form.pickup.options,
    times: form.time.options,
    vehicles: form.vehicle.options,
    countryCodes: form.countryCodes,
    maxYearsAhead: form.dateRule.maxYearsAhead,
  });
}

export type CreateCabEnquiryResult = {
  /**
   * Id (UUID) of the cab enquiry. `null` when a bot was caught, or when a repeated
   * form's id could not be looked up. Keep it on the server: a `null` here would
   * tell a bot that it was caught.
   */
  id: string | null;
  message: string;
};

/**
 * Business logic for the cab enquiry form on cab pages ("Send Query"). Cab
 * enquiries live in PostgreSQL (`cab_enquiries`, via Prisma).
 *
 * Steps: validate → stop bots → rate limit → save → email the admin (after the reply).
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response.
 *
 * @param raw       the parsed JSON body, not trusted yet
 * @param clientKey who is sending (the client IP), used for rate limiting
 */
export async function createCabEnquiry(raw: unknown, clientKey: string): Promise<CreateCabEnquiryResult> {
  // 1. Validate with the same zod schema the form uses in the browser.
  //    The browser check can be skipped (Postman, bots), so this is the real gate.
  const parsed = (await enquirySchema()).safeParse(raw);
  if (!parsed.success) throw ApiError.validation(cabFieldErrors(parsed.error));
  const input = parsed.data;

  // 2. Honeypot (a hidden field people never see) or time trap (sent faster than a
  //    person can type): a bot sent this. Answer exactly like a success so the bot
  //    learns nothing, but save nothing.
  if (input.website || input.elapsedMs < MIN_FILL_MS) return { id: null, message: SENT_MESSAGE };

  // 3. Rate limit. The reply also says how long to wait (Retry-After).
  const limit = formSubmissionLimit.take(clientKey);
  if (!limit.allowed) {
    throw ApiError.rateLimited(limit.retryAfterSec, `Too many enquiries in a short time. ${await phoneFallback()}`);
  }

  // 4. The database client. Missing settings mean we cannot save.
  let db;
  try {
    db = getDb();
  } catch (error) {
    throw await cannotSave(error);
  }

  // 5. Save. Only the fields listed here are saved. The unique submission_id
  //    (made by the migration, always there) stops a double click saving twice.
  try {
    const enquiry = await db.cabEnquiry.create({
      data: {
        submissionId: input.submissionId,
        pickup: input.pickup,
        drop: input.drop,
        date: input.date,
        time: input.time,
        vehicle: input.vehicle,
        name: input.name,
        // Saved in lower case, so searches and replies are consistent.
        email: input.email.toLowerCase(),
        countryCode: input.countryCode,
        phone: input.phone,
        // The form may send an empty page; only a real slug is saved.
        ...(input.page ? { page: input.page } : {}),
      },
    });

    // 6. Tell the admin, after the reply has gone to the visitor. notifyAdmin never throws,
    //    and an email problem is only logged: the enquiry is already saved.
    //    Repeats (below) and bots (above) send nothing.
    after(() =>
      notifyAdmin(
        cabEnquiryEmail({
          id: enquiry.id,
          pickup: enquiry.pickup,
          drop: enquiry.drop,
          date: enquiry.date,
          time: enquiry.time,
          vehicle: enquiry.vehicle,
          name: enquiry.name,
          email: enquiry.email,
          countryCode: enquiry.countryCode,
          phone: enquiry.phone,
          page: enquiry.page ?? undefined,
          receivedAt: enquiry.createdAt,
        }),
        { replyTo: enquiry.email, idempotencyKey: `cab-enquiry/${input.submissionId}` },
      ),
    );

    return { id: enquiry.id, message: SENT_MESSAGE };
  } catch (error) {
    // Same submissionId saved before: a double click, or a retry after a lost reply.
    // The enquiry IS saved, so answer with success.
    // (submission_id is the only unique column a new cab enquiry can clash on.)
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
      const existing = await db.cabEnquiry.findUnique({ where: { submissionId: input.submissionId }, select: { id: true } }).catch(() => null);
      return { id: existing?.id ?? null, message: SENT_MESSAGE };
    }
    if (isDatabaseDown(error)) throw await cannotSave(error);
    throw error; // anything else → withErrorHandler
  }
}

async function cannotSave(error: unknown): Promise<ApiError> {
  console.error("[cab-enquiry] The database is not available:", error);
  return ApiError.serviceUnavailable(`We couldn't save your query just now. ${await phoneFallback()}`);
}

/**
 * Admin dashboard: how many cab enquiries are new, and how many in total.
 * Checks the user itself, so a page that forgets its guard still can't read this.
 */
export async function cabEnquiryCounts(user: SessionUser): Promise<{ new: number; total: number }> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  const db = getDb();
  const [newCount, total] = await Promise.all([db.cabEnquiry.count({ where: { status: "new" } }), db.cabEnquiry.count()]);
  return { new: newCount, total };
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of cab enquiries for the admin list, with a count per status. */
export async function listCabEnquiries(user: SessionUser, query: ListQuery<EnquiryStatus>): Promise<Paged<AdminCabEnquiry>> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  const db = getDb();
  const where = {
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...containsAny(query.q, ["name", "email", "phone", "pickup", "drop", "vehicle"]),
  };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByStatus = () => db.cabEnquiry.groupBy({ by: ["status"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: ENQUIRY_STATUS_LIST,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.cabEnquiry.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }), db.cabEnquiry.count({ where })]),
    countByStatus,
    toItem: toAdminCabEnquiry,
  });
}

/** One cab enquiry, or 404. */
export async function getCabEnquiry(user: SessionUser, id: string): Promise<AdminCabEnquiry> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  if (!isUuid(id)) throw ApiError.notFound("No cab enquiry with this id.");
  const doc = await getDb().cabEnquiry.findUnique({ where: { id } });
  if (!doc) throw ApiError.notFound("No cab enquiry with this id.");
  return toAdminCabEnquiry(doc);
}

/** Changes the status and/or the private note. An empty note removes it. */
export async function updateCabEnquiry(user: SessionUser, id: string, raw: unknown): Promise<AdminCabEnquiry> {
  if (!hasPermission(user, "cab_enquiries:edit")) throw ApiError.forbidden();
  const parsed = updateEnquiryAdminSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(enquiryAdminErrors(parsed.error));
  if (!isUuid(id)) throw ApiError.notFound("No cab enquiry with this id.");
  const { status, adminNote } = parsed.data;

  const db = getDb();
  const data: { status?: EnquiryStatus; adminNote?: string | null } = {};
  if (status !== undefined) data.status = status;
  if (adminNote !== undefined) data.adminNote = adminNote || null; // empty → removed

  const before = await db.cabEnquiry.findUnique({ where: { id } });
  if (!before) throw ApiError.notFound("No cab enquiry with this id.");
  let doc;
  try {
    doc = await db.cabEnquiry.update({ where: { id }, data });
  } catch (error) {
    // Deleted between reading and saving.
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("No cab enquiry with this id.");
    throw error;
  }

  const changes = diffFields(before, doc, ["status", "adminNote"]);
  if (changes.length) await recordAudit(user, { action: "cab_enquiry.update", target: { type: "cab_enquiry", id, label: `${doc.pickup} → ${doc.drop} (${doc.name})` }, changes });

  return toAdminCabEnquiry(doc);
}

type StoredCabEnquiry = {
  id: string;
  pickup: string;
  drop: string;
  date: string;
  time: string;
  vehicle: string;
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  page?: string | null;
  status: string;
  adminNote?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

function toAdminCabEnquiry(d: StoredCabEnquiry): AdminCabEnquiry {
  return {
    id: d.id,
    pickup: d.pickup,
    drop: d.drop,
    date: d.date,
    time: d.time,
    vehicle: d.vehicle,
    name: d.name,
    email: d.email,
    countryCode: d.countryCode,
    phone: d.phone,
    page: d.page ?? null,
    status: (ENQUIRY_STATUS_LIST as readonly string[]).includes(d.status) ? (d.status as EnquiryStatus) : "new",
    adminNote: d.adminNote ?? "",
    createdAt: (d.createdAt ?? new Date(0)).toISOString(),
    updatedAt: (d.updatedAt ?? d.createdAt ?? new Date(0)).toISOString(),
  };
}
