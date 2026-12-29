import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { requireRole } from "@/features/auth/server/guards";
import { StaffForm } from "@/features/staff/components/staff-form";
import { PERMISSION_SECTIONS } from "@/server/auth/permissions";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Add staff" };

/** <ADMIN_BASE>/staff/new/: add a person. Admins only. */
export default function NewStaffPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <NewStaff />
    </Suspense>
  );
}

async function NewStaff() {
  await requireRole("admin");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.staff} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Staff
      </Link>
      <h1 className="mt-3 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Add staff</h1>
      <p className="mt-2 text-moss">They&apos;ll get a temporary password and choose their own when they first log in.</p>
      <div className={`${card} mt-8 p-6 sm:p-8`}>
        <StaffForm sections={PERMISSION_SECTIONS.map((s) => ({ id: s.id, label: s.label, own: s.own }))} />
      </div>
    </div>
  );
}
