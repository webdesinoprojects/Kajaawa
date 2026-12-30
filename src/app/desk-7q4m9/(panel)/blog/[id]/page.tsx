import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { getBlogCategories } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { BlogEditor, DeletePost } from "@/features/blog/components/editor/blog-editor";
import { blogTourOptions, getPostAdmin } from "@/features/blog/server/blog-admin.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit post" };

/** <ADMIN_BASE>/blog/:id/: edit, preview, publish or delete a post. Needs blog:view (edit to change). */
export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PostView params={params} />
    </Suspense>
  );
}

async function PostView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("blog:view");
  const { id } = await params;
  const [record, tours] = await Promise.all([
    getPostAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    blogTourOptions(user),
  ]);
  const canEdit = canChange(user, "blog", record.createdById);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.blog} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Blog
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.post.title || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      <BlogEditor linkPages={await linkablePages()} key={record.id} initial={record} canEdit={canEdit} tours={tours} categories={(await getBlogCategories()).map((c) => ({ value: c.id, label: c.name }))} destinations={await destinationChoices()} />

      <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-6 lg:pl-[15rem]">
        {canEdit && record.status === "draft" ? <DeletePost id={record.id} title={record.post.title || record.slug} /> : null}
        <HistoryPanel user={user} type="blog_post" id={record.id} />
      </div>
    </div>
  );
}
