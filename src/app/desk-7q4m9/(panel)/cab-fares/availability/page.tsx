import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/**
 * The old Cab fares → Availability tab moved to Cab inventory → All stock (20 Dec 2026): stock is
 * now per trip. Old links and bookmarks land there, on the same day.
 */
export default async function OldAvailabilityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const date = (await searchParams).date;
  redirect(`${ADMIN_PATHS.cabInventory}all/${typeof date === "string" ? `?date=${encodeURIComponent(date)}` : ""}`);
}
