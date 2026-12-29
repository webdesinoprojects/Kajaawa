import "server-only";
import { ApiError } from "@/server/utils/api-error";

/**
 * Who may do what in the admin. Pure code, no database.
 *
 * - Role `admin`: every permission, and manages staff.
 * - Role `staff`: only the permissions ticked for them.
 *
 * Each section has a View and an Edit permission. Edit includes View: you can't
 * change what you can't see. Sections where staff add items (`own: true`) also have
 * Edit own (client request, 29 Dec 2026): see everything, add items, and change only the
 * items they added themselves (`createdById`; a photo's `uploadedById`). Items from before
 * then have no `createdById`, so they stay view only. What one record holds for everybody
 * (home page, cab stock, booking settings and terms, blog categories) needs Edit.
 *
 * Checks: adding needs `x:edit_own`; changing an item goes through `assertCanChange`. Add a section here when a new admin area is built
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
  { id: "home", label: "Home page", own: false },
  { id: "enquiries", label: "Enquiries", own: false },
  /** Also the online cab bookings and their payments (decided 9 Dec 2026, BOOKING_AND_PAYMENT.md 7e). */
  { id: "cab_enquiries", label: "Cab enquiries & bookings", own: false },
  { id: "destinations", label: "Destinations", own: true },
  { id: "tours", label: "Tours", own: true },
  { id: "blog", label: "Blog", own: true },
  /** The /cars/ pages, the /cars/ page itself and the cab booking form's options. */
  { id: "cab_pages", label: "Cab pages", own: true },
  /** Cab types, route / airport / hourly fares, taxi packages, booking rules and terms. */
  { id: "cab_fares", label: "Cab fares & packages", own: true },
  /**
   * How many cabs each city has by date, and what is booked and free (decided 20 Dec 2026: its
   * own permission, so stock can be given without prices). Customer names in its booking lists
   * also need cab_enquiries.
   */
  { id: "cab_inventory", label: "Cab inventory", own: false },
  /** The old-site pages that moved into the database (package lists first, MOVE_PLAN.md). */
  { id: "pages", label: "Pages", own: true },
  { id: "redirects", label: "Redirects", own: true },
  /** Customer reviews, shown on tour, experience and destination pages (decided 15 Dec 2026). */
  { id: "reviews", label: "Reviews", own: true },
  /**
   * The photo gallery. Every logged-in staff member can open it, pick photos and upload
   * (decision 10.28) without this; Edit is what matters: renaming, descriptions,
   * replacing. Deleting is for the role admin only (client request, 29 Dec 2026).
   */
  { id: "gallery", label: "Gallery (rename, replace)", own: true },
] as const;

export type Section = (typeof PERMISSION_SECTIONS)[number]["id"];
export type Access = "view" | "edit_own" | "edit";
/** Sections that offer Edit own. */
export type OwnSection = Extract<(typeof PERMISSION_SECTIONS)[number], { own: true }>["id"];
export type Permission = `${Section}:${"view" | "edit"}` | `${OwnSection}:edit_own`;

export const PERMISSIONS: readonly Permission[] = PERMISSION_SECTIONS.flatMap((s): Permission[] => [`${s.id}:view`, ...(s.own ? [`${s.id}:edit_own` as const] : []), `${s.id}:edit`]);

const KNOWN = new Set<string>(PERMISSIONS);

export const isPermission = (value: string): value is Permission => KNOWN.has(value);

/** The fields of a user that decide access. */
export type AccessHolder = { role: Role; permissions: readonly string[]; active: boolean };

/**
 * True when the user may do `permission`. An inactive user may do nothing.
 * Edit includes Edit own, and both include View.
 */
export function hasPermission(user: AccessHolder, permission: Permission): boolean {
  if (!user.active) return false;
  if (user.role === "admin") return true;
  if (user.permissions.includes(permission)) return true;
  const [section, access] = permission.split(":") as [Section, Access];
  if (access === "edit") return false;
  return user.permissions.includes(`${section}:edit`) || (access === "view" && user.permissions.includes(`${section}:edit_own`));
}

/** True when the user may change this item: they have Edit, or Edit own and added it themselves. */
export function canChange(user: AccessHolder & { id: string }, section: OwnSection, createdById: string | null): boolean {
  if (hasPermission(user, `${section}:edit`)) return true;
  return createdById === user.id && hasPermission(user, `${section}:edit_own`);
}

/** `canChange`, or ApiError 403. Every save, publish and delete of an item calls it. */
export function assertCanChange(user: AccessHolder & { id: string }, section: OwnSection, createdById: string | null): void {
  if (!canChange(user, section, createdById)) throw ApiError.forbidden("You can only change what you added yourself. Ask an admin to change this one.");
}

/** True when the user may open a section at all (for the sidebar). */
export const canSeeSection = (user: AccessHolder, section: Section) => hasPermission(user, `${section}:view`);

/**
 * Cleans a permission list before saving: drops unknown values and duplicates,
 * adds View wherever Edit or Edit own is ticked, and drops Edit own where Edit is ticked. Returned in the order of PERMISSIONS.
 */
export function normalizePermissions(values: readonly string[]): Permission[] {
  const picked = new Set(values.filter(isPermission));
  for (const p of [...picked]) {
    const [section, access] = p.split(":") as [Section, Access];
    if (access !== "view") picked.add(`${section}:view`);
    if (access === "edit") picked.delete(`${section}:edit_own` as Permission);
  }
  return PERMISSIONS.filter((p) => picked.has(p));
}

/** What a user can open, in words, for their account page: one line per section. */
export function describeAccess(user: AccessHolder): { section: string; access: string; short: string }[] {
  return PERMISSION_SECTIONS.flatMap((s) => {
    if (hasPermission(user, `${s.id}:edit`)) return [{ section: s.label, access: "View and edit", short: "edit" }];
    if (s.own && hasPermission(user, `${s.id}:edit_own`)) return [{ section: s.label, access: "View all, add, and edit only what they added", short: "edit own" }];
    if (hasPermission(user, `${s.id}:view`)) return [{ section: s.label, access: "View only", short: "view" }];
    return [];
  });
}
