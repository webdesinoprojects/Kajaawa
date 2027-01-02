import "server-only";
import { CAB_FARE_SETTING_KEYS } from "@/content/cab-booking/schema";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission, type Permission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { pagedList } from "@/server/db/paged-list";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { AUDIT_TARGET_TYPES, type AuditAction, type AuditChange, type AuditEntry, type AuditTargetType } from "../audit.types";

/**
 * Writing and reading the audit log (PostgreSQL `audit_log`, via Prisma).
 *
 * Recording happens right after a change is saved. It never throws: the change
 * already happened, so a failure to record it is logged loudly instead of
 * failing the user's action. (Saving both in one transaction would close that
 * gap; not needed yet.)
 */

const VALUE_MAX = 500;

type NewEntry = {
  action: AuditAction;
  target: { type: AuditTargetType; id: string; label: string };
  changes?: AuditChange[];
};

/** Adds one entry. Never throws. Entries without changes are still recorded (e.g. a password reset). */
export async function recordAudit(actor: SessionUser, entry: NewEntry): Promise<void> {
  try {
    // Every record's id is a UUID; anything else can't be stored (target_id is a uuid column).
    if (!isUuid(entry.target.id)) throw new Error(`target id "${entry.target.id}" is not a UUID`);
    await getDb().auditLog.create({
      data: {
        actorId: actor.id,
        actorName: actor.name.slice(0, 80),
        actorEmail: actor.email.slice(0, 254),
        action: entry.action,
        targetType: entry.target.type,
        targetId: entry.target.id,
        targetLabel: entry.target.label.slice(0, 200),
        changes: (entry.changes ?? []).map((c) => ({ field: c.field, before: clip(c.before), after: clip(c.after) })),
      },
    });
  } catch (error) {
    console.error(`[audit] Could not record ${entry.action} on ${entry.target.type} ${entry.target.id}:`, error);
  }
}

/**
 * The fields that differ between `before` and `after`, as audit changes.
 * Arrays are compared as sets and shown comma-separated; booleans as "true"/"false".
 */
export function diffFields(before: Record<string, unknown>, after: Record<string, unknown>, fields: string[]): AuditChange[] {
  const show = (v: unknown): string | null => {
    if (v === undefined || v === null || v === "") return null;
    if (Array.isArray(v)) return v.length ? [...v].map(String).sort().join(", ") : null;
    return String(v);
  };
  return fields.flatMap((field) => {
    const b = show(before[field]);
    const a = show(after[field]);
    return b === a ? [] : [{ field, before: b, after: a }];
  });
}

/** Activity page: every entry, newest first, optionally one target type. Admins only. */
export async function listAudit(user: SessionUser, query: ListQuery<AuditTargetType>): Promise<Paged<AuditEntry>> {
  if (user.role !== "admin") throw ApiError.forbidden();
  const db = getDb();

  // The page's "status" tabs are the target types here.
  const where = query.status === "all" ? {} : { targetType: query.status };
  // Declared on its own: Prisma's groupBy types can't be inferred from pagedList's parameter.
  const countByType = () => db.auditLog.groupBy({ by: ["targetType"], _count: { _all: true } });
  return pagedList({
    query,
    statuses: AUDIT_TARGET_TYPES,
    // Newest first; the id (UUID v7, in time order) breaks ties.
    page: ({ skip, take }) =>
      Promise.all([db.auditLog.findMany({ where, orderBy: [{ at: "desc" }, { id: "desc" }], skip, take }), db.auditLog.count({ where })]),
    countByStatus: async () => (await countByType()).map((g) => ({ status: g.targetType, _count: g._count })),
    toItem: toEntry,
  });
}

/** What a user needs to read a record's history. Missing (staff) = the admin role. */
const VIEW_PERMISSION: Partial<Record<AuditTargetType, Permission>> = {
  enquiry: "enquiries:view",
  cab_enquiry: "cab_enquiries:view",
  booking: "cab_enquiries:view",
  // Experiences are in Tours since 18 Dec 2026: their older history needs the same access.
  experience: "tours:view",
  destination: "destinations:view",
  tour: "tours:view",
  blog_post: "blog:view",
  cab_page: "cab_pages:view",
  page: "pages:view",
  redirect: "redirects:view",
  review: "reviews:view",
  // Attractions use the destinations permission (decided 16 Dec 2026).
  attraction: "destinations:view",
  // Hotels use the tours permission (16 Dec 2026).
  hotel: "tours:view",
  cab_fare: "cab_fares:view",
  taxi_package: "cab_fares:view",
  // Single settings are decided by their key (settingPermission).
  // Every staff member can open the gallery, so its history needs no permission (see auditFor).
};

/** What may see a single setting's history; undefined = admins only (the site settings). */
async function settingPermission(id: string): Promise<Permission | undefined> {
  const key = isUuid(id) ? (await getDb().contentSetting.findUnique({ where: { id }, select: { key: true } }))?.key : undefined;
  if (key && (Object.values(CAB_FARE_SETTING_KEYS) as string[]).includes(key)) return "cab_fares:view";
  if (key?.startsWith("cabs.")) return "cab_pages:view";
  if (key === "home" || key === "tours.index" || key === "attractions.index" || key === "things.index") return "home:view";
  return undefined;
}

/**
 * The history of one record (newest first, up to 30). The user must be allowed
 * to see that record: enquiries need view access, staff need the admin role.
 */
export async function auditFor(user: SessionUser, type: AuditTargetType, id: string): Promise<AuditEntry[]> {
  const permission = type === "content_setting" ? await settingPermission(id) : VIEW_PERMISSION[type];
  const allowed = type === "media" || (permission ? hasPermission(user, permission) : user.role === "admin");
  if (!allowed) throw ApiError.forbidden();
  if (!isUuid(id)) return [];
  const rows = await getDb().auditLog.findMany({
    where: { targetType: type, targetId: id },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: 30,
  });
  return rows.map(toEntry);
}

function clip(v: string | null): string | null {
  if (v === null) return null;
  return v.length > VALUE_MAX ? `${v.slice(0, VALUE_MAX - 1)}…` : v;
}

type StoredEntry = {
  id: string;
  at: Date;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  /** JSON from the database: read defensively. */
  changes: unknown;
};

function toEntry(d: StoredEntry): AuditEntry {
  return {
    id: d.id,
    at: d.at.toISOString(),
    actor: { id: d.actorId, name: d.actorName, email: d.actorEmail },
    action: d.action as AuditAction,
    target: { type: d.targetType as AuditTargetType, id: d.targetId, label: d.targetLabel },
    changes: readChanges(d.changes),
  };
}

/** The `changes` JSON as a list of changes; anything malformed is skipped. */
function readChanges(json: unknown): AuditChange[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((c): AuditChange[] => {
    if (typeof c !== "object" || c === null || typeof (c as { field?: unknown }).field !== "string") return [];
    const { field, before, after } = c as { field: string; before?: unknown; after?: unknown };
    return [{ field, before: typeof before === "string" ? before : null, after: typeof after === "string" ? after : null }];
  });
}
