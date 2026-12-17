import "server-only";
import { resolveSitePath } from "@/content/routes";
import { liveAddressOf } from "../live-address";
import { liveAddresses } from "./linkable-pages";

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

/** Link blocks with only their live links, their addresses resolved to where the pages are today. Empty blocks are dropped. */
export function keepLiveGroups(groups: readonly LinkGroup[], isLive: (href: string) => boolean): LinkGroup[] {
  return groups
    .map((g) => ({ title: g.title, links: g.links.filter((l) => isLive(l.href)).map((l) => ({ label: l.label, href: resolveSitePath(l.href) })) }))
    .filter((g) => g.links.length);
}

/** A page's link blocks ready to show. */
export async function liveTagGroups(groups: readonly LinkGroup[]): Promise<LinkGroup[]> {
  return keepLiveGroups(groups, await liveLinkTest());
}
