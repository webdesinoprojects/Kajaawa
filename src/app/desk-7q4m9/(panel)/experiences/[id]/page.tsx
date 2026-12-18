import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { isUuid } from "@/server/db/ids";
import { getDb } from "@/server/db/prisma";

/**
 * <ADMIN_BASE>/experiences/:id/: an old link to an experience. Experiences are in Admin → Tours
 * since 18 Dec 2026, at the same address; this opens it there (or the Experiences filter when it
 * hasn't moved yet, or the id is unknown).
 */
export default function ExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Moved params={params} />
    </Suspense>
  );
}

async function Moved({ params }: { params: Promise<{ id: string }> }): Promise<never> {
  await requirePermission("tours:view");
  const { id } = await params;
  const db = getDb();
  const old = isUuid(id) ? await db.experience.findUnique({ where: { id }, select: { slug: true } }) : null;
  const tour = old ? await db.tour.findUnique({ where: { slug: old.slug }, select: { id: true } }) : null;
  redirect(tour ? `${ADMIN_PATHS.tours}${tour.id}/` : `${ADMIN_PATHS.tours}?type=experience`);
}
