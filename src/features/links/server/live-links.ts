import "server-only";
import { resolveSitePath } from "@/content/routes";
import { liveAddressOf } from "../live-address";
import { liveAddresses, liveTitles } from "./linkable-pages";

/**
 * Hides, on the website, the links whose page isn't live (client decisions, 17 Dec 2026): an
 * unpublished or deleted tour, a draft attraction, a removed guide. The link comes back by
 * itself when its page is live again. A block left with no links, and a section left with no
 * blocks, disappear. Used for a destination's Explore links, more Explore sections and Nearby
 * cards, and an experience's link blocks.
 */

/** Whether a saved address opens a live page. Read once per page. */
export async function liveLinkTest(): Promise<(href: string) => boolean> {
  const live = await liveAddresses();
  return (href) => {
    const address = liveAddressOf(href);
    return address !== null && live.has(address);
  };
}

type LinkGroup = { title: string; links: { label: string; href: string }[] };

/**
 * A destination's Explore link blocks, or an experience's link blocks, ready to show (client decision, 18 Dec 2026): each link's
 * text is the linked page's current title, not typed by the admin, so it follows the page when
 * it is renamed. Links to pages that aren't live are left out, and a block left empty.
 */
export async function liveTitledGroups(groups: readonly { title: string; links: readonly { href: string }[] }[]): Promise<LinkGroup[]> {
  const titles = await liveTitles();
  const titleOf = (href: string) => {
    const address = liveAddressOf(href);
    return address === null ? undefined : titles.get(address);
  };
  return groups
    .map((g) => ({
      title: g.title,
      links: g.links.flatMap((l) => {
        const label = titleOf(l.href);
        return label ? [{ label, href: resolveSitePath(l.href) }] : [];
      }),
    }))
    .filter((g) => g.links.length);
}
