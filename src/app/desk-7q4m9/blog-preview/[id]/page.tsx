import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requirePermission } from "@/features/auth/server/guards";
import { BlogPostView } from "@/features/blog/components/post-view";
import { getPostAdmin } from "@/features/blog/server/blog-admin.service";
import { ApiError } from "@/server/utils/api-error";

export const metadata: Metadata = { title: "Preview" };

/**
 * <ADMIN_BASE>/blog-preview/:id/: the saved post exactly as the website would draw it,
 * drafts included (decision 10.2). Only logged-in staff with blog:view; never indexed
 * (the admin layout and the proxy's header). Outside the admin frame on purpose.
 */
export default function BlogPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-moss">Loading the preview…</p>}>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("blog:view");
  const { id } = await params;
  const record = await getPostAdmin(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  return <BlogPostView post={record.post} notice={record.status === "draft" ? "Draft preview · not on the website" : "Preview"} />;
}
