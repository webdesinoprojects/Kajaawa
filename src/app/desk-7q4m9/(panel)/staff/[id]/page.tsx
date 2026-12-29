import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDate, formatDateTime, initialsOf } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requireRole } from "@/features/auth/server/guards";
import { StaffActions } from "@/features/staff/components/staff-actions";
import { StaffForm } from "@/features/staff/components/staff-form";
import { getStaff } from "@/features/staff/server/staff.service";
import { PERMISSION_SECTIONS } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit staff" };

/** <ADMIN_BASE>/staff/:id/: edit a person's details and access; reset or deactivate. Admins only. */
export default function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <StaffMemberView params={params} />
    </Suspense>
  );
}

async function StaffMemberView({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole("admin");
  const { id } = await params;
  const member = await getStaff(actor, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={ADMIN_PATHS.staff} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Staff
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className={`grid size-14 place-items-center rounded-2xl font-display text-[1.2rem] font-semibold ${member.active ? "bg-river text-jade" : "bg-fog text-moss"}`}
        >
          {initialsOf(member.name)}
        </span>
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-3 font-display text-[clamp(1.6rem,3vw,2.2rem)] leading-tight font-bold tracking-[-0.03em]">
            {member.name}
            {member.isYou ? <span className="label rounded-full bg-jade/40 px-2.5 py-1 text-[0.65rem] text-river">You</span> : null}
            {!member.active ? <span className="label rounded-full bg-fog px-2.5 py-1 text-[0.65rem] text-moss">Inactive</span> : null}
          </h1>
          <p className="text-moss">{member.email}</p>
        </div>
      </div>
      <p className="mt-3 text-[0.88rem] text-moss">
        Added {formatDate(member.createdAt)} · Last login {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "never"}
        {member.mustChangePassword ? " · Still on a temporary password" : ""}
      </p>

      <div className={`${card} mt-8 p-6 sm:p-8`}>
        <h2 className="mb-6 font-display text-[1.15rem] font-semibold">Details and access</h2>
        <StaffForm sections={PERMISSION_SECTIONS.map((s) => ({ id: s.id, label: s.label, own: s.own }))} member={member} />
      </div>

      <div className="mt-6">
        <StaffActions member={member} />
      </div>

      <div className="mt-6">
        <HistoryPanel user={actor} type="staff" id={member.id} />
      </div>
    </div>
  );
}
