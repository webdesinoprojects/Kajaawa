import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { PageEditScreen } from "@/features/pages/components/editor/page-edit-screen";

export const metadata: Metadata = { title: "Edit page" };

/** <ADMIN_BASE>/pages/:id/: edit a page; publish, unpublish or move it. Needs pages:view (edit to change). */
export default function PageEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PageEditScreen params={params} area="pages" />
    </Suspense>
  );
}
