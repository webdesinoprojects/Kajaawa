import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { PageEditScreen } from "@/features/pages/components/editor/page-edit-screen";

export const metadata: Metadata = { title: "Edit page" };

/** <ADMIN_BASE>/company-pages/:id/: edit a company or legal page (content and search text only). Needs pages:view (edit to change). */
export default function CompanyPageEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PageEditScreen params={params} area="company" />
    </Suspense>
  );
}
