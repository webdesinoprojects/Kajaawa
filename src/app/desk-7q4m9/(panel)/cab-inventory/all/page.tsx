import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/** The old per-trip "All stock" tab (20 Dec 2026) became the city screen (21 Dec 2026); old links land there. */
export default async function OldAllStockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Reading the request first keeps the page per request (a redirect during prerendering fails).
  await searchParams;
  redirect(ADMIN_PATHS.cabInventory);
}
