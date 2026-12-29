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
  fileName: "name",
  alt: "description",
};

const VALUE_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  closed: "Closed",
  published: "Published",
  draft: "Draft",
  hidden: "Hidden",
  admin: "Admin",
  staff: "Staff",
  true: "Active",
  false: "Inactive",
};

const SECTION_LABELS: Record<string, string> = {
  enquiries: "Enquiries",
  cab_enquiries: "Cab enquiries & bookings",
  experiences: "Experiences",
  destinations: "Destinations",
  tours: "Tours",
  blog: "Blog",
  cab_pages: "Cab pages",
  cab_fares: "Cab fares & packages",
  cab_inventory: "Cab inventory",
  pages: "Pages",
  redirects: "Redirects",
  reviews: "Reviews",
  gallery: "Gallery",
};

const value = (v: string | null) => (v === null || v === "" ? "empty" : (VALUE_LABELS[v] ?? v));

/** "cab_enquiries:edit, cab_enquiries:view" → "Cab enquiries (edit)". Edit already includes view. */
function accessText(v: string | null): string {
  if (!v) return "no access";
  const perms = v.split(",").map((p) => p.trim());
  const sections = [...new Set(perms.map((p) => p.split(":")[0]!))];
  return sections
    .map((s) => `${SECTION_LABELS[s] ?? s} (${perms.includes(`${s}:edit`) ? "edit" : perms.includes(`${s}:edit_own`) ? "edit own" : "view"})`)
    .join(", ");
}

/** "Ravi Kumar" → "Ravi". */
const first = (name: string) => name.split(/\s+/)[0] || name;

/** What happened, e.g. "changed the status of Priya Sharma's enquiry". No actor. */
export function describeAction(entry: AuditEntry): string {
  const t = entry.target.label;
  // Cab inventory saves are filed under the trip's own record (route, transfer, package or the
  // hourly settings), labelled "cab stock of …" (20 Dec 2026).
  if (t.startsWith("cab stock of ") || t.startsWith("cab charges of ")) return `changed the ${t}`;
  switch (entry.action) {
    case "enquiry.update":
      return `updated ${t}'s enquiry`;
    case "cab_enquiry.update":
      return `updated the cab enquiry ${t}`;
    case "booking.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "cancelled") return `cancelled the booking ${t}`;
      if (status?.after === "completed") return `marked the booking ${t} completed`;
      if (entry.changes.some((c) => c.field === "payment problem")) return `marked a payment problem on ${t} as handled`;
      if (entry.changes.some((c) => c.field === "email")) return `sent an email again for ${t}`;
      return `updated the booking ${t}`;
    }
    case "destination.create":
      return `added the destination ${t}`;
    case "destination.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the destination ${t}`;
      if (status?.after === "draft") return `unpublished the destination ${t}`;
      return `edited the destination ${t}`;
    }
    case "attraction.create":
      return `added the attraction ${t}`;
    case "attraction.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the attraction ${t}`;
      if (status?.after === "draft") return `unpublished the attraction ${t}`;
      return `edited the attraction ${t}`;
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
    case "cab_fare.create":
      return `added the ${t}`;
    case "cab_fare.update": {
      const active = entry.changes.find((c) => c.field === "active");
      if (active?.after === "false") return `hid the ${t}`;
      if (active?.after === "true") return `showed the ${t} again`;
      return `changed the ${t}`;
    }
    case "cab_fare.delete":
      return `removed the ${t}`;
    case "taxi_package.create":
      return `added the taxi package ${t}`;
    case "taxi_package.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the taxi package ${t}`;
      if (status?.after === "draft") return `unpublished the taxi package ${t}`;
      return `edited the taxi package ${t}`;
    }
    case "taxi_package.delete":
      return `deleted the taxi package ${t}`;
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
    case "hotel.create":
      return `added the hotel ${t}`;
    case "hotel.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the hotel ${t}`;
      if (status?.after === "draft") return `unpublished the hotel ${t}`;
      return `edited the hotel ${t}`;
    }
    case "review.create":
      return `added the review by ${t}`;
    case "review.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "hidden") return `hid the review by ${t}`;
      if (status?.after === "published") return `showed the review by ${t} again`;
      return `edited the review by ${t}`;
    }
    case "review.delete":
      return `deleted the review by ${t}`;
    case "blog_post.create":
      return `added the blog post ${t}`;
    case "blog_post.update": {
      const status = entry.changes.find((c) => c.field === "status");
      if (status?.after === "published") return `published the blog post ${t}`;
      if (status?.after === "draft") return `unpublished the blog post ${t}`;
      return `edited the blog post ${t}`;
    }
    case "blog_post.delete":
      return `deleted the blog post ${t}`;
    case "media.upload":
      return `added the photo ${t} to the gallery`;
    case "media.film_upload":
      return `uploaded the film ${t}`;
    case "media.update":
      return `edited the photo ${t}`;
    case "media.replace":
      return `replaced the picture of the photo ${t} (same address)`;
    case "media.delete":
      return `deleted the photo ${t} from the gallery`;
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
