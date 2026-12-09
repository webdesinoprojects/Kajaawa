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
};
