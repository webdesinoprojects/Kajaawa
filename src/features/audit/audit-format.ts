/**
 * Turns audit entries into plain sentences for the Activity page and history
 * panels. Pure functions, safe for the browser.
 */
import type { AuditChange, AuditEntry } from "./audit.types";

const FIELD_LABELS: Record<string, string> = {
  status: "status",
  adminNote: "team note",
  name: "name",
  role: "role",
  permissions: "access",
  active: "active",
  path: "address",
};

const VALUE_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  closed: "Closed",
  published: "Published",
  draft: "Draft",
  admin: "Admin",
  staff: "Staff",
  true: "Active",
  false: "Inactive",
};

const SECTION_LABELS: Record<string, string> = {
  enquiries: "Enquiries",
  cab_enquiries: "Cab enquiries",
  experiences: "Experiences",
  destinations: "Destinations",
  tours: "Tours",
  cab_pages: "Cab pages",
  pages: "Pages",
  redirects: "Redirects",
};

const value = (v: string | null) => (v === null || v === "" ? "empty" : (VALUE_LABELS[v] ?? v));

/** "cab_enquiries:edit, cab_enquiries:view" → "Cab enquiries (edit)". Edit already includes view. */
function accessText(v: string | null): string {
  if (!v) return "no access";
  const perms = v.split(",").map((p) => p.trim());
  const sections = [...new Set(perms.map((p) => p.split(":")[0]!))];
  return sections
    .map((s) => `${SECTION_LABELS[s] ?? s} (${perms.includes(`${s}:edit`) ? "edit" : "view"})`)
    .join(", ");
}

/** "Ravi Kumar" → "Ravi". */
const first = (name: string) => name.split(/\s+/)[0] || name;

/** What happened, e.g. "changed the status of Priya Sharma's enquiry". No actor. */
export function describeAction(entry: AuditEntry): string {
  const t = entry.target.label;
  switch (entry.action) {
    case "enquiry.update":
      return `updated ${t}'s enquiry`;
    case "cab_enquiry.update":
      return `updated the cab enquiry ${t}`;
    case "destination.create":
      return `added the destination ${t}`;
    case "destination.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the destination ${t}`;
      if (status?.after === "draft") return `unpublished the destination ${t}`;
      return `edited the destination ${t}`;
    }
    case "tour.create":
      return `added the tour ${t}`;
    case "tour.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the tour ${t}`;
      if (status?.after === "draft") return `unpublished the tour ${t}`;
      return `edited the tour ${t}`;
    }
    case "cab_page.create":
      return `added the cab page ${t}`;
    case "cab_page.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the cab page ${t}`;
      if (status?.after === "draft") return `unpublished the cab page ${t}`;
      return `edited the cab page ${t}`;
    }
    case "page.create":
      return `added the page ${t}`;
    case "page.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the page ${t}`;
      if (status?.after === "draft") return `unpublished the page ${t}`;
      return `edited the page ${t}`;
    }
    case "page.address_change":
      return `moved the page ${t} to a new address`;
    case "content_setting.update":
      return `edited ${t}`;
    case "redirect.create":
      return `added the redirect from ${t}`;
    case "redirect.update":
      return `changed the redirect from ${t}`;
    case "redirect.delete":
      return `removed the redirect from ${t}`;
    case "experience.create":
      return `added the experience ${t}`;
    case "experience.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the experience ${t}`;
      if (status?.after === "draft") return `unpublished the experience ${t}`;
      return `edited the experience ${t}`;
    }
    case "staff.create":
      return `added ${t} to the staff`;
    case "staff.update": {
      const active = entry.changes.find((c) => c.field === "active");
      if (active?.after === "false") return `deactivated ${t}`;
      if (active?.after === "true") return `reactivated ${t}`;
      return `changed ${t}'s details`;
    }
    case "staff.password_reset":
      return `reset ${first(t)}'s password`;
    case "account.password_change":
      return "changed their own password";
  }
}

/** One line per changed field: "Status: New → Closed". Notes show only that they changed. */
export function describeChange(change: AuditChange): string {
  const label = FIELD_LABELS[change.field] ?? change.field;
  const cap = label[0]!.toUpperCase() + label.slice(1);
  if (change.field === "adminNote") {
    if (!change.before) return `${cap} added: “${change.after}”`;
    if (!change.after) return `${cap} removed`;
    return `${cap} changed to “${change.after}”`;
  }
  // A new record has no "before": just say what it was set to.
  if (change.before === null && change.after !== null) {
    return `${cap}: ${change.field === "permissions" ? accessText(change.after) : value(change.after)}`;
  }
  if (change.field === "permissions") return `${cap}: ${accessText(change.before)} → ${accessText(change.after)}`;
  return `${cap}: ${value(change.before)} → ${value(change.after)}`;
}
