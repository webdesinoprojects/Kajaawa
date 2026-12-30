import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { getBlogCategories } from "@/features/settings/server/settings.service";
import { destinationChoices } from "@/features/destinations/server/where-it-shows";
import { BlogEditor } from "@/features/blog/components/editor/blog-editor";
import { blogTourOptions } from "@/features/blog/server/blog-admin.service";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Write a post" };

/** <ADMIN_BASE>/blog/new/: write a post. It starts as a draft. Needs blog:edit. */
export default function NewPostPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewPost />
    </Suspense>
  );
}

async function NewPost() {
  const user = await requirePermission("blog:edit_own");
  const tours = await blogTourOptions(user);
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.blog} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Blog
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Write a post</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Preview it, then publish when it&apos;s ready.</p>
      </div>
      <BlogEditor linkPages={await linkablePages()} initial={null} canEdit tours={tours} categories={(await getBlogCategories()).map((c) => ({ value: c.id, label: c.name }))} destinations={await destinationChoices()} />
    </div>
  );
}
