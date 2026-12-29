import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime } from "@/features/admin-shell/format";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { requireUser } from "@/features/auth/server/guards";
import { MediaForm } from "@/features/media/components/media-form";
import type { AdminMediaDetail } from "@/features/media/media-admin.types";
import { getMedia } from "@/features/media/server/media.service";
import { canChange } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Photo" };

/** <ADMIN_BASE>/gallery/:id/: one photo, where it is used, its name and description. Any staff member can look; gallery:edit to change; role admin to delete. */
export default function PhotoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PhotoView params={params} />
    </Suspense>
  );
}

async function PhotoView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const photo = await getMedia(id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={ADMIN_PATHS.gallery} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Gallery
      </Link>
      <h1 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em] break-words">{photo.fileName}</h1>
      <p className="mt-1 mb-6 text-[0.9rem] text-moss">{details(photo)}</p>

      <div className={`${card} overflow-clip`}>
        {/* The stored file itself, whole: the admin is checking what it is. */}
        {/* "?v=": after "Replace photo" the browser shows the new picture here at once, not the one it kept (admin only). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${photo.url}?v=${encodeURIComponent(photo.version)}`} alt={photo.alt} className="max-h-[28rem] w-full bg-fog object-contain" />
        <p className="border-t border-ink/10 px-5 py-3 font-mono text-[0.78rem] break-all text-moss select-all">{photo.url}</p>
      </div>

      <div className={`${card} mt-4 p-5 sm:p-7`}>
        <MediaForm key={photo.id} initial={photo} canEdit={canChange(user, "gallery", photo.uploadedById)} canDelete={user.role === "admin"} />
      </div>

      <div className={`${card} mt-4 p-5 sm:p-7`}>
        <h2 className="font-display text-[1.15rem] font-semibold">Where it is used</h2>
        {photo.uses.length ? (
          <ul className="mt-3 flex flex-col gap-1.5 text-[0.95rem]">
            {photo.uses.map((use, i) => (
              <li key={i}>
                {use.href ? (
                  <Link href={use.href} className="text-river hover:underline">
                    {use.label}
                  </Link>
                ) : (
                  use.label
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-moss">{photo.kind === "old_site" ? "Not used by anything saved in the admin. The design itself may still use it." : "Not used anywhere."}</p>
        )}
      </div>

      <div className="mt-8">
        <HistoryPanel user={user} type="media" id={photo.id} />
      </div>
    </div>
  );
}

/** "Old site photo · 975 × 650 · 120 KB" or "Uploaded 8 Dec 2026 by Asha · …". */
function details(photo: AdminMediaDetail): string {
  const added = photo.kind === "old_site" ? "Old site photo" : `Uploaded ${formatDateTime(photo.createdAt)}${photo.uploadedBy ? ` by ${photo.uploadedBy}` : ""}`;
  const size = photo.width && photo.height ? `${photo.width} × ${photo.height}` : null;
  const weight = photo.bytes ? (photo.bytes >= 1024 * 1024 ? `${(photo.bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(photo.bytes / 1024))} KB`) : null;
  return [added, size, weight].filter(Boolean).join(" · ");
}
