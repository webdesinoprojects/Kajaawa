import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { primaryButton } from "@/features/admin-shell/components/ui";
import { requireRole } from "@/features/auth/server/guards";
import { StaffTable, type StaffRow } from "@/features/staff/components/staff-table";
import { listStaff } from "@/features/staff/server/staff.service";
import { describeAccess } from "@/server/auth/permissions";
import { PlusIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Staff" };

/** <ADMIN_BASE>/staff/: everyone who can log in to the admin. Admins only. */
export default function StaffPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <StaffList />
    </Suspense>
  );
}

async function StaffList() {
  const actor = await requireRole("admin");
  const staff = await listStaff(actor);
  const rows: StaffRow[] = staff.map((m) => ({
    ...m,
    access:
      m.role === "admin"
        ? "Everything"
        : describeAccess(m)
            .map((a) => `${a.section} (${a.access === "View and edit" ? "edit" : "view"})`)
            .join(", ") || "Nothing yet",
  }));
  const active = staff.filter((m) => m.active).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Staff</h1>
          <p className="mt-2 text-moss">
            {active} active {active === 1 ? "person" : "people"}
            {staff.length > active ? `, ${staff.length - active} inactive` : ""}. Choose what each person can open.
          </p>
        </div>
        <Link href={`${ADMIN_PATHS.staff}new/`} className={primaryButton}>
          <PlusIcon />
          Add staff
        </Link>
      </div>
      <div className="mt-8">
        <StaffTable rows={rows} />
      </div>
    </div>
  );
}
