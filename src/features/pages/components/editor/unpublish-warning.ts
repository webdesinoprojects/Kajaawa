/**
 * The "Unpublish anyway?" text shown before a page or cab page that others link to is
 * unpublished (MOVE_PLAN.md decision 10.3, and T4 for cab pages). Used by the page editor
 * and the cab page editor; each passes its own `…/links/` API address.
 */
import type { ApiBody } from "@/server/utils/api-response";
import type { PageBacklinks } from "../../pages-admin.types";

/** Who links to the record, as a warning to confirm; null when nobody does. */
export async function unpublishWarning(linksUrl: string): Promise<{ title: string; text: string } | null> {
  let links: PageBacklinks;
  try {
    const res = await fetch(linksUrl, { signal: AbortSignal.timeout(30_000) });
    const reply = (await res.json()) as ApiBody<PageBacklinks>;
    if (!reply.ok) throw new Error(reply.error.message);
    links = reply.data!;
  } catch {
    return { title: "Unpublish this page?", text: "Couldn't check which pages link to it. Links to it on other pages may lead to “not found”." };
  }
  const n = links.pages.length;
  if (!n && !links.home) return null;
  const parts: string[] = [];
  if (n) {
    const names = links.pages.slice(0, 5).map((p) => p.title).join(", ");
    parts.push(`${n} ${n === 1 ? "page links" : "pages link"} to this page (${names}${n > 5 ? `, and ${n - 5} more` : ""}). Their cards and link-list items to it will be hidden.`);
  }
  if (links.home) parts.push("The home page links to it too. Those links are fixed until the home page moves into the admin, so they will lead to “not found”.");
  return { title: n ? `${n} ${n === 1 ? "page links" : "pages link"} to this page. Unpublish anyway?` : "The home page links to this page. Unpublish anyway?", text: parts.join(" ") };
}
