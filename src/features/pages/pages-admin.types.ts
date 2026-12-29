/**
 * Pages (the old-site pages in the database) as the admin screens see them. Safe for the browser.
 */
import type { PageCategory } from "@/content/pages/categories";
import type { Page } from "@/content/pages/schema";
import type { AdminPageStatus } from "./pages-admin.schema";

/** One row of the admin list. */
export type AdminPageRow = {
  id: string;
  path: string;
  /** The page's H1. */
  title: string;
  category: PageCategory;
  status: AdminPageStatus;
  locked: boolean;
  updatedAt: string;
  updatedBy: string | null;
};

/** One page, for the edit screen. */
export type AdminPage = {
  id: string;
  /** The page's address, also under this name for the shared editor frame ("View on site"). */
  slug: string;
  status: AdminPageStatus;
  locked: boolean;
  page: Page;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
};

/** What the editor's pickers offer: every tour (drafts too, marked) for the tour cards. */
export type PageLinkOptions = { tours: { value: string; label: string }[] };

/** Who links to a page: shown before it is unpublished (decision 10.3). */
export type PageBacklinks = {
  /** Other pages whose cards or text link to it (in the database or still in JSON). */
  pages: { path: string; title: string }[];
  /** The home page links to it. Those links are fixed text until the home page moves, so they stay. */
  home: boolean;
};
