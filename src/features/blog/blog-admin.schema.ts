/**
 * What the admin sends when it saves a blog post. Safe for the browser.
 * The post itself is checked by `blogPostSchema` (src/content/blog/schema.ts).
 */
import { z } from "zod";
import { blogPostSchema, type BlogPost } from "@/content/blog/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const BLOG_STATUS_LIST = ["published", "draft"] as const;
export type AdminBlogStatus = (typeof BLOG_STATUS_LIST)[number];
export const BLOG_STATUS_LABELS: Record<AdminBlogStatus, string> = { published: "Published", draft: "Draft" };

/** POST: a new post (starts as a draft). */
export const createPostSchema = z.object({ post: z.unknown() });
/** PUT: the whole post, plus the version the editor started from. */
export const savePostSchema = z.object({ post: z.unknown(), version: z.string().min(1, "Missing version. Reload the page and try again.") });
/** PATCH: publish or unpublish. */
export const postStatusSchema = z.object({ status: z.enum(BLOG_STATUS_LIST) });

export function checkPost(raw: unknown): { ok: true; post: BlogPost } | { ok: false; fields: Record<string, string> } {
  const parsed = blogPostSchema.safeParse(raw);
  if (parsed.success) return { ok: true, post: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}
