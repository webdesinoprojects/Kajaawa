import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { Dashboard } from "@/features/admin-shell/components/dashboard";
import { requireUser } from "@/features/auth/server/guards";
import { cabPageCounts } from "@/features/cabs/server/cab-pages.service";
import { cabEnquiryCounts } from "@/features/cabs/server/cabs.service";
import { bookingsSummary } from "@/features/bookings/server/bookings-admin.service";
import { destinationCounts } from "@/features/destinations/server/destinations.service";
import { enquiryCounts } from "@/features/enquiry/server/enquiry.service";
import { experienceCounts } from "@/features/experiences/server/experiences.service";
import { pageCounts } from "@/features/pages/server/pages.service";
import { tourCounts } from "@/features/tours/server/tours.service";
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
  const [enquiries, cabEnquiries, bookings, tours, experiences, destinations, cabPages, pages] = await Promise.all([
    hasPermission(user, "enquiries:view") ? enquiryCounts(user) : null,
    hasPermission(user, "cab_enquiries:view") ? cabEnquiryCounts(user) : null,
    bookingsSummary(user),
    hasPermission(user, "tours:view") ? tourCounts(user) : null,
    hasPermission(user, "experiences:view") ? experienceCounts(user) : null,
    hasPermission(user, "destinations:view") ? destinationCounts(user) : null,
    hasPermission(user, "cab_pages:view") ? cabPageCounts(user) : null,
    hasPermission(user, "pages:view") ? pageCounts(user) : null,
  ]);
  return <Dashboard name={user.name} enquiries={enquiries} cabEnquiries={cabEnquiries} bookings={bookings} content={{ tours, experiences, destinations, cabPages, pages }} now={new Date()} />;
}
