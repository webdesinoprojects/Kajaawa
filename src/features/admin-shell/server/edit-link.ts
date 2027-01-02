import "server-only";
import { parseThemePageSegment, sectionAt } from "@/content/destinations/slugs";
import { hasAddressCode } from "@/content/address-codes";
import { ADMIN_PATHS } from "@/config/admin";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { canChange, hasPermission, type OwnSection, type Permission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";

/**
 * "Edit this page" (client request, 21 Dec 2026): the admin editor for a public address,
 * or null when the page has none, or this user may not edit it. Shown only to logged-in
 * staff, as a button in the bottom-left corner of every page (EditPageButton).
 *
 * The match goes by the address alone, the same way the public routes do, and looks the
 * item up by its slug to get the editor's id. A draft still has an editor, so it counts.
 */
export type EditLink = { href: string; label: string };

/** `own`: an item, which staff with Edit own may open here only if they added it. */
type Found = { href: string; label: string } & ({ permission: Permission } | { own: OwnSection; createdById: string | null });

/** "/destinations/meghalaya/tours/" → ["destinations", "meghalaya", "tours"]. */
const partsOf = (path: string) => path.split("/").filter(Boolean).map((p) => decodeURIComponent(p));

/** The destination editor opened on one of its tabs (the editor reads ?tab=). */
const destinationTab = async (slug: string, tab?: string): Promise<Found | null> => {
  const d = await getDb().destination.findUnique({ where: { slug }, select: { id: true, createdById: true } });
  if (!d) return null;
  return { href: `${ADMIN_PATHS.destinations}${d.id}/${tab ? `?tab=${tab}` : ""}`, label: "Edit this page", own: "destinations", createdById: d.createdById };
};

async function find(path: string): Promise<Found | null> {
  const db = getDb();
  const parts = partsOf(path);
  const [first, second, third, fourth] = parts;

  if (!first) return { href: ADMIN_PATHS.homePage, label: "Edit this page", permission: "home:edit" };

  switch (first) {
    case "tours":
    case "experiences": {
      // /tours/ and its numbered pages: the Tours page's own texts.
      if (!second || second === "page") return { href: ADMIN_PATHS.toursPage, label: "Edit this page", permission: "home:edit" };
      const tour = await db.tour.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
      return tour ? { href: `${ADMIN_PATHS.tours}${tour.id}/`, label: "Edit this tour", own: "tours", createdById: tour.createdById } : null;
    }
    case "destinations": {
      if (!second) return { href: ADMIN_PATHS.destinations, label: "Edit destinations", permission: "destinations:edit_own" };
      if (!third) return destinationTab(second);
      if (third === "attractions" && fourth) {
        const attraction = await db.attraction.findUnique({ where: { slug: fourth }, select: { id: true, createdById: true } });
        return attraction ? { href: `${ADMIN_PATHS.attractions}${attraction.id}/`, label: "Edit this attraction", own: "destinations", createdById: attraction.createdById } : null;
      }
      // A theme page (…/family-tours/, …/adventure-things-to-do/, 21 Dec 2026): the Theme pages tab.
      if (!fourth && parseThemePageSegment(third)) return destinationTab(second, "themes");
      // The section at this folder ("things-to-do" for a new destination, 21 Dec 2026).
      const section = sectionAt(second, third);
      const tab = section && ({ tours: "tours", experiences: "things", attractions: "attractions", cabs: "cabs" } as const)[section];
      return tab ? destinationTab(second, tab) : null;
    }
    case "blog": {
      if (!second) return { href: ADMIN_PATHS.blog, label: "Edit blog posts", permission: "blog:edit_own" };
      if (second === "categories" || second === "destinations") return { href: ADMIN_PATHS.blogCategories, label: "Edit blog categories", permission: "blog:edit" };
      const post = await db.blogPost.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
      return post ? { href: `${ADMIN_PATHS.blog}${post.id}/`, label: "Edit this post", own: "blog", createdById: post.createdById } : null;
    }
    case "cars": {
      if (!second) return { href: `${ADMIN_PATHS.cabPages}cars-page/`, label: "Edit this page", permission: "cab_pages:edit" };
      // A taxi package added in the client's address style lives here too (21 Dec 2026).
      if (hasAddressCode(second, "taxiPackage")) {
        const pkg = await db.taxiPackage.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
        return pkg ? { href: `${ADMIN_PATHS.taxiPackages}${pkg.id}/`, label: "Edit this package", own: "cab_fares", createdById: pkg.createdById } : null;
      }
      const page = await db.cabPage.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
      return page ? { href: `${ADMIN_PATHS.cabPages}${page.id}/`, label: "Edit this page", own: "cab_pages", createdById: page.createdById } : null;
    }
    case "attractions": {
      // An attraction added in the client's address style: /attractions/<slug>/ (21 Dec 2026).
      if (!second) return { href: ADMIN_PATHS.attractionsPage, label: "Edit this page", permission: "home:edit" };
      const attraction = await db.attraction.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
      return attraction ? { href: `${ADMIN_PATHS.attractions}${attraction.id}/`, label: "Edit this attraction", own: "destinations", createdById: attraction.createdById } : null;
    }
    case "things-to-do":
      return second ? null : { href: ADMIN_PATHS.thingsPage, label: "Edit this page", permission: "home:edit" };
    case "taxi-packages": {
      if (!second) return { href: ADMIN_PATHS.taxiPackages, label: "Edit taxi packages", permission: "cab_fares:edit_own" };
      const pkg = await db.taxiPackage.findUnique({ where: { slug: second }, select: { id: true, createdById: true } });
      return pkg ? { href: `${ADMIN_PATHS.taxiPackages}${pkg.id}/`, label: "Edit this package", own: "cab_fares", createdById: pkg.createdById } : null;
    }
    case "account":
    case "booking":
    case "cab-search":
      return null;
  }

  // The old site's pages (/shillong-taxi/, /about-us/, /places/…) kept in Admin → Pages. Its
  // editor moves a company page to Company & legal by itself. Pages still read from their
  // JSON file have no editor, so no button.
  const page = await db.page.findUnique({ where: { path: `/${parts.join("/")}/` }, select: { id: true, createdById: true } });
  return page ? { href: `${ADMIN_PATHS.pages}${page.id}/`, label: "Edit this page", own: "pages", createdById: page.createdById } : null;
}

export async function editLinkFor(user: SessionUser, path: string): Promise<EditLink | null> {
  if (user.mustChangePassword || !path.startsWith("/")) return null;
  const found = await find(path);
  if (!found) return null;
  const allowed = "own" in found ? canChange(user, found.own, found.createdById) : hasPermission(user, found.permission);
  return allowed ? { href: found.href, label: found.label } : null;
}
