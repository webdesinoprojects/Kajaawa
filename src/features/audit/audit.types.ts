/**
 * The audit log: who changed what in the admin, and when. Shared types (safe for
 * the browser). Passwords and hashes are never recorded, only that a change happened.
 */

export const AUDIT_ACTIONS = [
  "enquiry.update",
  "cab_enquiry.update",
  /** Completed, cancelled, team note, a payment problem handled, an email sent again (the changes say which). */
  "booking.update",
  "experience.create",
  "experience.update",
  "destination.create",
  "destination.update",
  "tour.create",
  "tour.update",
  "blog_post.create",
  /** Saved, published or unpublished (a `status` change says which). */
  "blog_post.update",
  "blog_post.delete",
  "cab_page.create",
  "cab_page.update",
  /** A cab type, route, airport transfer, hourly package or service area (the label says which). */
  "cab_fare.create",
  "cab_fare.update",
  "cab_fare.delete",
  "taxi_package.create",
  "taxi_package.update",
  "taxi_package.delete",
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
  "review.create",
  /** Edited, hidden or shown again (a "status" change says which). */
  "review.update",
  "review.delete",
  "attraction.create",
  /** Content saved, or published / unpublished (a "status" change). */
  "attraction.update",
  "hotel.create",
  /** Content saved, or published / unpublished (a "status" change). */
  "hotel.update",
  /** A photo added to the gallery (uploaded in the Gallery or from a form). */
  "media.upload",
  /** A background film uploaded in an editor (24 Dec 2026); its label is its address. */
  "media.film_upload",
  /** A photo's name or description changed. */
  "media.update",
  /** A photo's picture replaced, keeping its address (21 Dec 2026). */
  "media.replace",
  /** A photo deleted from the gallery (and its files from the uploads folder). */
  "media.delete",
  "staff.create",
  "staff.update",
  "staff.password_reset",
  "account.password_change",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_TARGET_TYPES = [
  "enquiry",
  "cab_enquiry",
  "booking",
  "staff",
  "experience",
  "destination",
  "tour",
  "cab_page",
  "page",
  "redirect",
  "content_setting",
  "media",
  "blog_post",
  "cab_fare",
  "taxi_package",
  "review",
  "attraction",
  "hotel",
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
