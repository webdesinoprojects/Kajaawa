import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime, formatIsoDay } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { ContactActions } from "@/features/enquiry/components/contact-actions";
import { EnquiryStatusEditor } from "@/features/enquiry/components/enquiry-status-editor";
import { StatusPill } from "@/features/enquiry/components/status-pill";
import { getEnquiry } from "@/features/enquiry/server/enquiry.service";
import { hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon, ArrowUpRightIcon } from "@/ui/icons";
import { ADMIN_API } from "@/config/admin";

export const metadata: Metadata = { title: "Enquiry" };

/** <ADMIN_BASE>/enquiries/:id/: one enquiry, its status and team note. Needs enquiries:view (edit to change). */
export default function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <EnquiryView params={params} />
    </Suspense>
  );
}

async function EnquiryView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("enquiries:view");
  const { id } = await params;
  const e = await getEnquiry(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  const travellers = `${e.adults} adult${e.adults === 1 ? "" : "s"}${e.children ? `, ${e.children} child${e.children === 1 ? "" : "ren"}` : ""}`;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={ADMIN_PATHS.enquiries} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Enquiries
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">{e.name}</h1>
        <StatusPill status={e.status} />
      </div>
      <p className="mt-1 text-moss">
        {e.tourTitle ? `Asked about ${e.tourTitle}` : "General query"} · Received {formatDateTime(e.createdAt)}
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="contact-heading" className={`${card} p-6`}>
            <h2 id="contact-heading" className="label text-moss">
              Customer
            </h2>
            <dl className="mt-4 grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Phone">{e.phone}</Item>
              <Item label="Email">
                <span className="break-all">{e.email}</span>
              </Item>
            </dl>
            <div className="mt-5">
              <ContactActions phone={e.phone} email={e.email} subject={e.tourTitle ? `Your enquiry: ${e.tourTitle}` : "Your enquiry with Kajaawa"} />
            </div>
          </section>

          <section aria-labelledby="trip-heading" className={`${card} p-6`}>
            <h2 id="trip-heading" className="label text-moss">
              Trip
            </h2>
            <dl className="mt-4 grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Travel date">{formatIsoDay(e.travelDate)}</Item>
              <Item label="Travellers">{travellers}</Item>
              <Item label="Tour" wide>
                {e.tourSlug && e.tourTitle ? (
                  <a href={`/tours/${e.tourSlug}/`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-river hover:underline">
                    {e.tourTitle} <ArrowUpRightIcon />
                  </a>
                ) : (
                  <span className="text-moss">General query (not from a tour page)</span>
                )}
              </Item>
            </dl>
          </section>

          <section aria-labelledby="message-heading" className={`${card} p-6`}>
            <h2 id="message-heading" className="label text-moss">
              Their message
            </h2>
            <p className="mt-3 text-[1rem] leading-relaxed whitespace-pre-wrap">{e.message}</p>
          </section>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <aside aria-label="Status and team note" className={`${card} p-6`}>
          <EnquiryStatusEditor endpoint={`${ADMIN_API}/enquiries/${e.id}/`} status={e.status} adminNote={e.adminNote} canEdit={hasPermission(user, "enquiries:edit")} />
          <p className="mt-5 border-t border-ink/10 pt-4 text-[0.8rem] text-moss">Last updated {formatDateTime(e.updatedAt)}</p>
          </aside>
          <HistoryPanel user={user} type="enquiry" id={e.id} />
        </div>
      </div>
    </div>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-[0.82rem] text-moss">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
