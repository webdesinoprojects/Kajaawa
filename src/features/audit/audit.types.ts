/**
 * The audit log: who changed what in the admin, and when. Shared types (safe for
 * the browser). Passwords and hashes are never recorded, only that a change happened.
 */

export const AUDIT_ACTIONS = [
  "enquiry.update",
  "cab_enquiry.update",
  "experience.create",
  "experience.update",
  "destination.create",
  "destination.update",
  "tour.create",
  "tour.update",
  "cab_page.create",
  "cab_page.update",
  "page.create",
  /** Content saved, or published / unpublished (a "status" change). */
  "page.update",
  /** The page moved to a new address (a 301 redirect from the old one was added). */
  "page.address_change",
  /** A single record in content_settings: the /cars/ page, the cab form… */
  "content_setting.update",
  "redirect.create",
  "redirect.update",
  "redirect.delete",
  "staff.create",
  "staff.update",
  "staff.password_reset",
  "account.password_change",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_TARGET_TYPES = [
  "enquiry",
  "cab_enquiry",
  "staff",
  "experience",
  "destination",
  "tour",
  "cab_page",
  "page",
  "redirect",
  "content_setting",
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** One changed field. Values are short text snapshots (long notes are cut). */
export type AuditChange = { field: string; before: string | null; after: string | null };

/** An entry as the admin screens see it. */
export type AuditEntry = {
  id: string;
  at: string;
  actor: { id: string; name: string; email: string };
  action: AuditAction;
  target: { type: AuditTargetType; id: string; label: string };
  changes: AuditChange[];
};
