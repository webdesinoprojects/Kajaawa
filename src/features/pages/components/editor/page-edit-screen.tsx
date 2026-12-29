import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";
import { FIXED_PAGE_CATEGORIES } from "@/content/pages/categories";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requirePermission } from "@/features/auth/server/guards";
import { getPageAdmin, pageLinkOptions } from "@/features/pages/server/pages.service";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { boxPlaces } from "@/features/cab-booking/server/place-names.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";
import { linkablePages } from "@/features/links/server/linkable-pages";
import { PageEditor } from "./page-editor";

/**
 * The edit screen of a page, under Pages or under Company & legal. A page opened in the
 * wrong area (a link in the Activity log, an old bookmark) goes to its own.
 */
export async function PageEditScreen({ params, area }: { params: Promise<{ id: string }>; area: "pages" | "company" }) {
  const user = await requirePermission("pages:view");
  const { id } = await params;
  const [record, options, fares, places] = await Promise.all([
    getPageAdmin(user, id).catch((error: unknown) => {
      if (error instanceof ApiError && error.statusCode === 404) notFound();
      throw error;
    }),
    pageLinkOptions(user),
    getCabFares(),
    boxPlaces(),
  ]);
  // Taxi pages: the sightseeing locations their Cabs search form can open on.
  const boxLocations = fares.packageLocations().map((l) => ({ value: l.id, label: l.name }));
  const own = FIXED_PAGE_CATEGORIES.includes(record.page.category) ? "company" : "pages";
  if (own !== area) redirect(`${own === "company" ? ADMIN_PATHS.companyPages : ADMIN_PATHS.pages}${record.id}/`);

  return (
    <div>
      <div className="mx-auto max-w-6xl">
        <Link href={area === "company" ? ADMIN_PATHS.companyPages : ADMIN_PATHS.pages} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
          <ArrowLeftIcon />
          {area === "company" ? "Company & legal" : "Pages"}
        </Link>
        <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{record.page.title || record.slug}</h1>
        <p className="mt-1 mb-6 text-[0.9rem] text-moss">
          Last saved {formatDateTime(record.updatedAt)}
          {record.updatedBy ? ` by ${record.updatedBy}` : " (imported from the JSON files)"}
        </p>
      </div>

      {/* The editor keeps its own state after a save (it gets the saved record back), so it isn't remounted. */}
      <PageEditor key={record.id} initial={record} canEdit={canChange(user, "pages", record.createdById)} tours={options.tours} boxLocations={boxLocations} boxPlaces={places} linkPages={await linkablePages()} />

      <div className="mx-auto mt-10 max-w-6xl lg:pl-[15rem]">
        <HistoryPanel user={user} type="page" id={record.id} />
      </div>
    </div>
  );
}
