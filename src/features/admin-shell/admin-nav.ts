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
  | "bookings"
  | "destinations"
  | "tours"
  | "cab-pages"
  | "cab-fares"
  | "cab-inventory"
  | "taxi-packages"
  | "pages"
  | "company-pages"
  | "blog"
  | "blog-categories"
  | "home-page"
  | "site-settings"
  | "labels"
  | "themes"
  | "gallery"
  | "redirects"
  | "reviews"
  | "attractions"
  | "hotels"
  | "staff"
  | "activity";

export type NavItem = {
  id: NavId;
  label: string;
  href: string;
  ready: boolean;
  /** A red count beside the label (e.g. bookings that need attention); hidden when 0 or absent. */
  badge?: number;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: ADMIN_PATHS.home, ready: true },
  { id: "enquiries", label: "Enquiries", href: ADMIN_PATHS.enquiries, ready: true },
  { id: "cab-enquiries", label: "Cab enquiries", href: ADMIN_PATHS.cabEnquiries, ready: true },
  { id: "bookings", label: "Bookings", href: ADMIN_PATHS.bookings, ready: true },
  { id: "destinations", label: "Destinations", href: ADMIN_PATHS.destinations, ready: true },
  { id: "attractions", label: "Attractions", href: ADMIN_PATHS.attractions, ready: true },
  { id: "hotels", label: "Hotels", href: ADMIN_PATHS.hotels, ready: true },
  { id: "tours", label: "Tours", href: ADMIN_PATHS.tours, ready: true },
  { id: "cab-pages", label: "Cab pages", href: ADMIN_PATHS.cabPages, ready: true },
  { id: "cab-fares", label: "Cab fares", href: ADMIN_PATHS.cabFares, ready: true },
  { id: "cab-inventory", label: "Cab inventory", href: ADMIN_PATHS.cabInventory, ready: true },
  { id: "taxi-packages", label: "Taxi packages", href: ADMIN_PATHS.taxiPackages, ready: true },
  { id: "pages", label: "Pages", href: ADMIN_PATHS.pages, ready: true },
  { id: "company-pages", label: "Company & legal", href: ADMIN_PATHS.companyPages, ready: true },
  { id: "blog", label: "Blog", href: ADMIN_PATHS.blog, ready: true },
  { id: "blog-categories", label: "Blog categories", href: ADMIN_PATHS.blogCategories, ready: true },
  { id: "reviews", label: "Reviews", href: ADMIN_PATHS.reviews, ready: true },
  { id: "home-page", label: "Home page", href: ADMIN_PATHS.homePage, ready: true },
  { id: "gallery", label: "Gallery", href: ADMIN_PATHS.gallery, ready: true },
  { id: "labels", label: "Labels", href: ADMIN_PATHS.labels, ready: true },
  { id: "themes", label: "Themes", href: ADMIN_PATHS.themes, ready: true },
  { id: "redirects", label: "Redirects", href: ADMIN_PATHS.redirects, ready: true },
  { id: "site-settings", label: "Site settings", href: ADMIN_PATHS.siteSettings, ready: true },
  { id: "staff", label: "Staff", href: ADMIN_PATHS.staff, ready: true },
  { id: "activity", label: "Activity", href: ADMIN_PATHS.activity, ready: true },
];

/** What the header shows about the logged-in user. No ids, no session details. */
export type ShellUser = { name: string; email: string; roleLabel: string; initials: string };
