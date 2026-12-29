import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { requirePermission } from "@/features/auth/server/guards";
import { HotelEditor } from "@/features/hotels/components/hotel-editor";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add hotel" };

/** <ADMIN_BASE>/hotels/new/: add a hotel. It starts as a draft. Needs tours:edit. */
export default function NewHotelPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewHotel />
    </Suspense>
  );
}

async function NewHotel() {
  await requirePermission("tours:edit_own");
  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.hotels} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Hotels
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add hotel</h1>
        <p className="mt-2 mb-6 text-moss">It&apos;s saved as a draft. Publish it from its page when its photos are in.</p>
      </div>
      <HotelEditor initial={null} canEdit />
    </div>
  );
}
