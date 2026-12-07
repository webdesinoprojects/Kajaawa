/**
 * Redirects as the admin screens see them. Safe for the browser.
 */
import type { Redirect } from "@/content/redirects/schema";

/** One redirect, for the list and its edit screen. */
export type AdminRedirect = Redirect & {
  id: string;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};
