/**
 * Cab pages, the /cars/ page and the cab form as the admin screens see them. Safe for the browser.
 */
import type { CabForm, CabIndexPage, CabPage } from "@/content/cabs/schema";
import type { AdminCabPageStatus } from "./cab-pages-admin.schema";

/** One row of the admin list. */
export type AdminCabPageRow = {
  id: string;
  slug: string;
  /** The page's h1. */
  title: string;
  status: AdminCabPageStatus;
  updatedAt: string;
  updatedBy: string | null;
};

/** One cab page, for the edit screen. */
export type AdminCabPage = {
  id: string;
  slug: string;
  status: AdminCabPageStatus;
  page: CabPage;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** A single record (the /cars/ page or the cab form), for its edit screen. */
export type AdminCabSetting<T> = {
  id: string;
  key: string;
  content: T;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  updatedAt: string;
  updatedBy: string | null;
};
export type AdminCabIndex = AdminCabSetting<CabIndexPage>;
export type AdminCabForm = AdminCabSetting<CabForm>;

/** What the editor's pickers offer: tours for the tour rails (drafts too, marked). */
export type CabPageLinkOptions = { tours: { value: string; label: string }[] };
