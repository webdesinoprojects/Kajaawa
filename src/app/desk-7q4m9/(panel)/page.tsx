import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { Dashboard } from "@/features/admin-shell/components/dashboard";
import { requireUser } from "@/features/auth/server/guards";
import { cabEnquiryCounts } from "@/features/cabs/server/cabs.service";
import { enquiryCounts } from "@/features/enquiry/server/enquiry.service";
import { hasPermission } from "@/server/auth/permissions";

export const metadata: Metadata = { title: "Dashboard" };

/** <ADMIN_BASE>/: greeting and the numbers each user may see. */
export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <DashboardData />
    </Suspense>
  );
}

async function DashboardData() {
  const user = await requireUser();
  // The greeting uses the current time: render it at request time, never ahead of time.
  await connection();
  const [enquiries, cabEnquiries] = await Promise.all([
    hasPermission(user, "enquiries:view") ? enquiryCounts(user) : null,
    hasPermission(user, "cab_enquiries:view") ? cabEnquiryCounts(user) : null,
  ]);
  return <Dashboard name={user.name} enquiries={enquiries} cabEnquiries={cabEnquiries} now={new Date()} />;
}
