import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { HotelEditor } from "@/features/hotels/components/hotel-editor";
import { getHotelAdmin, toursUsingHotel } from "@/features/hotels/server/hotels.service";
import { hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Edit hotel" };

/** <ADMIN_BASE>/hotels/:id/: edit a hotel; publish or unpublish. Needs tours:view (edit to change). */
export default function HotelPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <HotelView params={params} />
    </Suspense>
  );
}

async function HotelView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("tours:view");
  const { id } = await params;
  const record = await getHotelAdmin(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={ADMIN_PATHS.hotels} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          Hotels
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.hotel.name || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <HotelEditor key={record.id} initial={record} canEdit={hasPermission(user, "tours:edit")} />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <UsedIn tours={await toursUsingHotel(record.slug)} />
      </div>

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="hotel" id={record.id} />
      </div>
    </div>
  );
}

/** "Used in N tours": the tours and experiences whose packages pick this hotel, each opening its editor (read-only here). */
function UsedIn({ tours }: { tours: { id: string; kind: "tour" | "experience"; title: string; draft: boolean; where: string[] }[] }) {
  return (
    <section aria-labelledby="used-in-title" className="rounded-2xl border border-ink/10 bg-white p-5 md:p-6">
      <h2 id="used-in-title" className="font-display text-[1.15rem] font-semibold">
        {tours.length ? `Used in ${tours.length} tour${tours.length === 1 ? "" : "s"}${tours.some((t) => t.kind === "experience") ? " and experiences" : ""}` : "Not used in any tour yet"}
      </h2>
      <p className="mt-1 text-[0.88rem] text-moss">
        {tours.length
          ? "Its photos and details show on each of these. To add or remove it, edit the tour: Packages, prices & hotels."
          : "Pick it at a stop in a tour's Packages, prices & hotels."}
      </p>
      {tours.length ? (
        <ul className="mt-4 divide-y divide-ink/10">
          {tours.map((t) => (
            <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-[0.92rem]">
              <Link href={`${t.kind === "tour" ? ADMIN_PATHS.tours : ADMIN_PATHS.experiences}${t.id}/`} className="font-medium text-river underline underline-offset-4">
                {t.title}
                {t.kind === "experience" ? <span className="ml-1.5 text-[0.8rem] font-normal text-moss no-underline">(experience)</span> : null}
              </Link>
              <span className="text-[0.85rem] text-moss">
                {t.where.join(" · ")}
                {t.draft ? " · draft" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
