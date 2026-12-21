import "server-only";

/**
 * Who may do what in the admin. Pure code, no database.
 *
 * - Role `admin`: every permission, and manages staff.
 * - Role `staff`: only the permissions ticked for them.
 *
 * Each section has a View and an Edit permission. Edit includes View: you can't
 * change what you can't see. Add a section here when a new admin area is built
 * (content, bookings…); the staff form and sidebar pick it up from this list.
 *
 * Client components (the permission picker) get this list as props from a server
 * page; they don't import this file.
 */

export const ROLES = ["admin", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin (everything, manages staff)",
  staff: "Staff (only what is ticked)",
};

/** Admin sections, in sidebar order. */
export const PERMISSION_SECTIONS = [
  /** The home page and the /tours/ page's heading and search text (decision 10.41). Site settings are admin-only. */
  { id: "home", label: "Home page" },
  { id: "enquiries", label: "Enquiries" },
  /** Also the online cab bookings and their payments (decided 9 Dec 2026, BOOKING_AND_PAYMENT.md 7e). */
  { id: "cab_enquiries", label: "Cab enquiries & bookings" },
  { id: "destinations", label: "Destinations" },
  { id: "tours", label: "Tours" },
  { id: "blog", label: "Blog" },
  /** The /cars/ pages, the /cars/ page itself and the cab booking form's options. */
  { id: "cab_pages", label: "Cab pages" },
  /** Cab types, route / airport / hourly fares, taxi packages, service areas, booking rules and terms. */
  { id: "cab_fares", label: "Cab fares & packages" },
  /**
   * How many cabs each city has by date, and what is booked and free (decided 20 Dec 2026: its
   * own permission, so stock can be given without prices). Customer names in its booking lists
   * also need cab_enquiries.
   */
  { id: "cab_inventory", label: "Cab inventory" },
  /** The old-site pages that moved into the database (package lists first, MOVE_PLAN.md). */
  { id: "pages", label: "Pages" },
  { id: "redirects", label: "Redirects" },
  /** Customer reviews, shown on tour, experience and destination pages (decided 15 Dec 2026). */
  { id: "reviews", label: "Reviews" },
  /**
   * The photo gallery. Every logged-in staff member can open it, pick photos and upload
   * (decision 10.28) without this; Edit is what matters: renaming, descriptions, deleting.
   */
  { id: "gallery", label: "Gallery (rename, delete)" },
] as const;

export type Section = (typeof PERMISSION_SECTIONS)[number]["id"];
export type Access = "view" | "edit";
export type Permission = `${Section}:${Access}`;

export const PERMISSIONS: readonly Permission[] = PERMISSION_SECTIONS.flatMap((s) => [`${s.id}:view`, `${s.id}:edit`] as const);

const KNOWN = new Set<string>(PERMISSIONS);

export const isPermission = (value: string): value is Permission => KNOWN.has(value);

export const ACCESS_LABELS: Record<Access, string> = { view: "View", edit: "Edit" };

/** The fields of a user that decide access. */
export type AccessHolder = { role: Role; permissions: readonly string[]; active: boolean };

/**
 * True when the user may do `permission`. An inactive user may do nothing.
 * Edit includes View.
 */
export function hasPermission(user: AccessHolder, permission: Permission): boolean {
  if (!user.active) return false;
  if (user.role === "admin") return true;
  if (user.permissions.includes(permission)) return true;
  const [section, access] = permission.split(":") as [Section, Access];
  return access === "view" && user.permissions.includes(`${section}:edit`);
}

/** True when the user may open a section at all (for the sidebar). */
export const canSeeSection = (user: AccessHolder, section: Section) => hasPermission(user, `${section}:view`);

/**
 * Cleans a permission list before saving: drops unknown values and duplicates,
 * and adds View wherever Edit is ticked. Returned in the order of PERMISSIONS.
 */
export function normalizePermissions(values: readonly string[]): Permission[] {
  const picked = new Set(values.filter(isPermission));
  for (const p of [...picked]) {
    const [section, access] = p.split(":") as [Section, Access];
    if (access === "edit") picked.add(`${section}:view`);
  }
  return PERMISSIONS.filter((p) => picked.has(p));
}

/** What a user can open, in words, for their account page: one line per section. */
export function describeAccess(user: AccessHolder): { section: string; access: string }[] {
  return PERMISSION_SECTIONS.flatMap((s) => {
    if (hasPermission(user, `${s.id}:edit`)) return [{ section: s.label, access: "View and edit" }];
    if (hasPermission(user, `${s.id}:view`)) return [{ section: s.label, access: "View only" }];
    return [];
  });
}
