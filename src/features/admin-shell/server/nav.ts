import "server-only";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission, type Permission, type Role } from "@/server/auth/permissions";
import { NAV_ITEMS, type NavId, type NavItem, type ShellUser } from "../admin-nav";

/** Who may see each sidebar item. Missing = every logged-in user. */
const ACCESS: Partial<Record<NavId, { permission: Permission } | { role: Role }>> = {
  enquiries: { permission: "enquiries:view" },
  "cab-enquiries": { permission: "cab_enquiries:view" },
  // Bookings share the cab enquiries permission (decided 9 Dec 2026).
  bookings: { permission: "cab_enquiries:view" },
  destinations: { permission: "destinations:view" },
  // Attractions share the destinations permission (decided 16 Dec 2026).
  attractions: { permission: "destinations:view" },
  // Hotels share the tours permission: they belong to tour packages (16 Dec 2026).
  hotels: { permission: "tours:view" },
  tours: { permission: "tours:view" },
  blog: { permission: "blog:view" },
  "blog-categories": { permission: "blog:view" },
  "home-page": { permission: "home:view" },
  "cab-pages": { permission: "cab_pages:view" },
  "cab-fares": { permission: "cab_fares:view" },
  // Its own permission (decided 20 Dec 2026), so stock can be given without prices.
  "cab-inventory": { permission: "cab_inventory:view" },
  "taxi-packages": { permission: "cab_fares:view" },
  pages: { permission: "pages:view" },
  "company-pages": { permission: "pages:view" },
  // gallery: every logged-in staff member (decision 10.28), so no rule.
  redirects: { permission: "redirects:view" },
  reviews: { permission: "reviews:view" },
  "site-settings": { role: "admin" },
  labels: { role: "admin" },
  themes: { role: "admin" },
  staff: { role: "admin" },
  activity: { role: "admin" },
};

/** The sidebar items this user may see. The pages check again: hiding a link is not security. */
export function navFor(user: SessionUser): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    const rule = ACCESS[item.id];
    if (!rule) return true;
    return "role" in rule ? user.role === rule.role : hasPermission(user, rule.permission);
  });
}

/** The few user details the header shows. */
export function shellUser(user: SessionUser): ShellUser {
  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?";
  return { name: user.name, email: user.email, roleLabel: user.role === "admin" ? "Admin" : "Staff", initials };
}
