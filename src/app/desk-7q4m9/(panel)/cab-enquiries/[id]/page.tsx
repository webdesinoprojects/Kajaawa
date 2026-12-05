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
import { getCabEnquiry } from "@/features/cabs/server/cabs.service";
import { ContactActions } from "@/features/enquiry/components/contact-actions";
import { EnquiryStatusEditor } from "@/features/enquiry/components/enquiry-status-editor";
import { StatusPill } from "@/features/enquiry/components/status-pill";
import { hasPermission } from "@/server/auth/permissions";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon, ArrowUpRightIcon } from "@/ui/icons";
import { ADMIN_API } from "@/config/admin";

export const metadata: Metadata = { title: "Cab enquiry" };

/** <ADMIN_BASE>/cab-enquiries/:id/: one cab enquiry, its status and team note. Needs cab_enquiries:view (edit to change). */
export default function CabEnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CabEnquiryView params={params} />
    </Suspense>
  );
}

async function CabEnquiryView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("cab_enquiries:view");
  const { id } = await params;
  const c = await getCabEnquiry(user, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  const fullPhone = `${c.countryCode}${c.phone}`;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={ADMIN_PATHS.cabEnquiries} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Cab enquiries
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">
          {c.pickup} → {c.drop}
        </h1>
        <StatusPill status={c.status} />
      </div>
      <p className="mt-1 text-moss">
        {c.name} · Received {formatDateTime(c.createdAt)}
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="trip-heading" className={`${card} p-6`}>
            <h2 id="trip-heading" className="label text-moss">
              Trip
            </h2>
            <dl className="mt-4 grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Pickup">{c.pickup}</Item>
              <Item label="Drop">{c.drop}</Item>
              <Item label="Date">{formatIsoDay(c.date)}</Item>
              <Item label="Time">{c.time}</Item>
              <Item label="Vehicle">{c.vehicle}</Item>
              <Item label="Sent from">
                {c.page ? (
                  <a href={`/cars/${c.page}/`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-river hover:underline">
                    /cars/{c.page}/ <ArrowUpRightIcon />
                  </a>
                ) : (
                  <span className="text-moss">Unknown page</span>
                )}
              </Item>
            </dl>
          </section>

          <section aria-labelledby="contact-heading" className={`${card} p-6`}>
            <h2 id="contact-heading" className="label text-moss">
              Customer
            </h2>
            <dl className="mt-4 grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Name">{c.name}</Item>
              <Item label="Phone">
                {c.countryCode} {c.phone}
              </Item>
              <Item label="Email" wide>
                <span className="break-all">{c.email}</span>
              </Item>
            </dl>
            <div className="mt-5">
              <ContactActions phone={fullPhone} email={c.email} subject={`Your cab: ${c.pickup} to ${c.drop}, ${formatIsoDay(c.date)}`} />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <aside aria-label="Status and team note" className={`${card} p-6`}>
          <EnquiryStatusEditor endpoint={`${ADMIN_API}/cab-enquiries/${c.id}/`} status={c.status} adminNote={c.adminNote} canEdit={hasPermission(user, "cab_enquiries:edit")} />
          <p className="mt-5 border-t border-ink/10 pt-4 text-[0.8rem] text-moss">Last updated {formatDateTime(c.updatedAt)}</p>
          </aside>
          <HistoryPanel user={user} type="cab_enquiry" id={c.id} />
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
