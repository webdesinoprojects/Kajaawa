import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { BlogCategoriesEditor } from "@/features/blog/components/editor/blog-categories-editor";
import { getBlogCategoriesAdmin } from "@/features/settings/server/settings-admin.service";
import { hasPermission } from "@/server/auth/permissions";

export const metadata: Metadata = { title: "Blog categories" };

/** <ADMIN_BASE>/blog-categories/: the blog's categories (Travel Guides…). Needs blog:view (edit to change). */
export default function BlogCategoriesPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <BlogCategoriesView />
    </Suspense>
  );
}

async function BlogCategoriesView() {
  const user = await requirePermission("blog:view");
  const record = await getBlogCategoriesAdmin(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Blog categories</h1>
        <p className="mt-2 mb-6 text-moss">
          What blog posts are about, for the blog&apos;s breadcrumbs and category pages. Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (the starting list)"}
        </p>
      </div>
      <BlogCategoriesEditor key={record.id} initial={record} canEdit={hasPermission(user, "blog:edit")} />
      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="content_setting" id={record.id} />
      </div>
    </div>
  );
}
