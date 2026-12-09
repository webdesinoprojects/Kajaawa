import "server-only";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission, type Permission, type Role } from "@/server/auth/permissions";
import { NAV_ITEMS, type NavId, type NavItem, type ShellUser } from "../admin-nav";

/** Who may see each sidebar item. Missing = every logged-in user. */
const ACCESS: Partial<Record<NavId, { permission: Permission } | { role: Role }>> = {
  enquiries: { permission: "enquiries:view" },
  "cab-enquiries": { permission: "cab_enquiries:view" },
  experiences: { permission: "experiences:view" },
  destinations: { permission: "destinations:view" },
  tours: { permission: "tours:view" },
  "cab-pages": { permission: "cab_pages:view" },
  pages: { permission: "pages:view" },
  "company-pages": { permission: "pages:view" },
  redirects: { permission: "redirects:view" },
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
