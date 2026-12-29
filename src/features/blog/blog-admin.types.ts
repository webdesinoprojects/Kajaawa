/** Blog posts as the admin screens see them. Safe for the browser. */
import type { BlogPost } from "@/content/blog/schema";
import type { AdminBlogStatus } from "./blog-admin.schema";

/** One row of the admin list. */
export type AdminBlogRow = {
  id: string;
  slug: string;
  title: string;
  status: AdminBlogStatus;
  author: string;
  publishedOn: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** One post, for the edit screen. */
export type AdminBlogPost = {
  id: string;
  slug: string;
  status: AdminBlogStatus;
  post: BlogPost;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  updatedAt: string;
  updatedBy: string | null;
  /** Who added it: "Edit own" staff may change only their own. null = older or imported. */
  createdById: string | null;
};

/**
 * A post as the destination editor's itineraries and travel guides sections list it
 * (16 Dec 2026): enough to know which rows it is in and to arrange it.
 */
export type BlogRowOption = {
  id: string;
  slug: string;
  title: string;
  category?: string;
  destinations: string[];
  showOn: string[];
  draft: boolean;
  publishedOn: string;
};
