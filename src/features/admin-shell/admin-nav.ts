/**
 * The admin sidebar's items, as plain data (safe for client components).
 * Which items a user sees is decided on the server by `navFor()` in
 * server/nav.ts; the sidebar only draws them.
 *
 * `ready: false` = the section isn't built yet: shown with a "Soon" tag, not linked.
 */
import { ADMIN_PATHS } from "@/config/admin";

export type NavId =
  | "dashboard"
  | "enquiries"
  | "cab-enquiries"
  | "experiences"
  | "destinations"
  | "tours"
  | "cab-pages"
  | "pages"
  | "company-pages"
  | "redirects"
  | "staff"
  | "activity";

export type NavItem = { id: NavId; label: string; href: string; ready: boolean };

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: ADMIN_PATHS.home, ready: true },
  { id: "enquiries", label: "Enquiries", href: ADMIN_PATHS.enquiries, ready: true },
  { id: "cab-enquiries", label: "Cab enquiries", href: ADMIN_PATHS.cabEnquiries, ready: true },
  { id: "experiences", label: "Experiences", href: ADMIN_PATHS.experiences, ready: true },
  { id: "destinations", label: "Destinations", href: ADMIN_PATHS.destinations, ready: true },
  { id: "tours", label: "Tours", href: ADMIN_PATHS.tours, ready: true },
  { id: "cab-pages", label: "Cab pages", href: ADMIN_PATHS.cabPages, ready: true },
  { id: "pages", label: "Pages", href: ADMIN_PATHS.pages, ready: true },
  { id: "company-pages", label: "Company & legal", href: ADMIN_PATHS.companyPages, ready: true },
  { id: "redirects", label: "Redirects", href: ADMIN_PATHS.redirects, ready: true },
  { id: "staff", label: "Staff", href: ADMIN_PATHS.staff, ready: true },
  { id: "activity", label: "Activity", href: ADMIN_PATHS.activity, ready: true },
];

/** What the header shows about the logged-in user. No ids, no session details. */
export type ShellUser = { name: string; email: string; roleLabel: string; initials: string };
