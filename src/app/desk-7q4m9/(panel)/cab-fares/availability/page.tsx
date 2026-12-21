import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/**
 * The old Cab fares → Availability tab: stock is set and seen in Cab inventory (by city and date
 * since 21 Dec 2026). Old links and bookmarks land there.
 */
export default async function OldAvailabilityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Reading the request first keeps the page per request (a redirect during prerendering fails).
  await searchParams;
  redirect(ADMIN_PATHS.cabInventory);
}
