import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { EmptyList, listHref, Pagination, SearchBox, StatusTabs } from "@/features/admin-shell/components/list-controls";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { formatDateTime, formatIsoDay } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import { BOOKING_TAB_LABELS, BOOKING_TABS, type AdminBookingRow, type BookingTab } from "@/features/bookings/bookings-admin.types";
import { AttentionTag, BookingStatusPill, dayAndTime, time12 } from "@/features/bookings/components/booking-status-pill";
import { listBookings } from "@/features/bookings/server/bookings-admin.service";
import { formatInr } from "@/features/experiences/format";
import { PAGE_SIZE, parseListQuery } from "@/server/utils/list-query";

export const metadata: Metadata = { title: "Bookings" };

const BASE = ADMIN_PATHS.bookings;
/** Decided 9 Dec 2026: the list opens on Upcoming. */
const DEFAULT_TAB: BookingTab = "upcoming";
const TABS = [...BOOKING_TABS, "all" as const].map((id) => ({ id, label: BOOKING_TAB_LABELS[id] }));

const EMPTY: Record<BookingTab | "all", { title: string; text: string }> = {
  upcoming: { title: "No upcoming trips", text: "Confirmed bookings show here until the trip is over, earliest pickup first." },
  attention: { title: "Nothing needs attention", text: "Payment problems and emails that couldn't be sent show here." },
  waiting: { title: "Nobody is paying right now", text: "Bookings show here while the customer is on the payment page." },
  completed: { title: "No completed trips yet", text: "Trips that are done show here." },
  expired: { title: "No expired bookings", text: "Bookings that weren't paid in time show here." },
  cancelled: { title: "No cancelled bookings", text: "Cancelled bookings show here." },
  all: { title: "No bookings yet", text: "Online cab bookings show here." },
};

/** <ADMIN_BASE>/bookings/: online cab bookings. Needs cab_enquiries:view (BOOKING_AND_PAYMENT.md 7e). */
export default function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <BookingList searchParams={searchParams} />
    </Suspense>
  );
}

async function BookingList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("cab_enquiries:view");
  const query = parseListQuery(await searchParams, BOOKING_TABS, DEFAULT_TAB);
  const list = await listBookings(user, query);
  const empty = EMPTY[query.status];

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Bookings</h1>
      <p className="mt-2 text-moss">Cabs booked and paid online. Refunds are made in the Cashfree dashboard for now.</p>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs basePath={BASE} tabs={TABS} current={query.status} counts={list.counts} q={query.q} defaultStatus={DEFAULT_TAB} />
        <SearchBox basePath={BASE} status={query.status} q={query.q} defaultStatus={DEFAULT_TAB} placeholder="Ref, name, phone or place" />
      </div>

      <div className="mt-6">
        {list.items.length ? (
          <Rows items={list.items} />
        ) : (
          <EmptyList
            title={query.q ? "No matches" : empty.title}
            text={query.q ? `Nothing matches “${query.q}” here.` : empty.text}
            clearHref={query.q ? listHref(BASE, { status: query.status, q: "" }, DEFAULT_TAB) : undefined}
          />
        )}
      </div>

      <div className="mt-5">
        <Pagination basePath={BASE} status={query.status} q={query.q} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={PAGE_SIZE} defaultStatus={DEFAULT_TAB} />
      </div>
    </div>
  );
}

function Rows({ items }: { items: AdminBookingRow[] }) {
  return (
    <>
      <div className="hidden overflow-clip rounded-2xl border border-ink/10 bg-white md:block">
        <table className="w-full text-left text-[0.92rem]">
          <thead className="border-b border-ink/10 bg-fog/60">
            <tr>
              {["Pickup", "Trip", "Customer", "Amount", "Status"].map((h) => (
                <th key={h} className="label px-5 py-3 font-normal text-moss">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {items.map((b) => (
              <tr key={b.ref} className="relative transition-colors hover:bg-fog/50">
                <td className="px-5 py-4 whitespace-nowrap">
                  {formatIsoDay(b.pickupDate)}
                  <p className="text-[0.85rem] text-moss">{time12(b.pickupTime)}</p>
                </td>
                <td className="px-5 py-4">
                  <Link
                    href={`${BASE}${b.ref}/`}
                    className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-mandarin"
                  >
                    {b.title}
                  </Link>
                  <p className="text-[0.85rem] text-moss">
                    <span className="font-mono">{b.ref}</span> · {b.vehicle}
                  </p>
                </td>
                <td className="px-5 py-4">
                  {b.name}
                  <p className="text-[0.85rem] whitespace-nowrap text-moss">+91 {b.phone}</p>
                </td>
                <td className="px-5 py-4 whitespace-nowrap tabular-nums">
                  {formatInr(b.total)}
                  <p className="text-[0.85rem] text-moss">{formatInr(b.payNow)} online</p>
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-col items-start gap-1.5">
                    <BookingStatusPill status={b.status} />
                    {b.needsAttention ? <AttentionTag /> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {items.map((b) => (
          <li key={b.ref}>
            <Link href={`${BASE}${b.ref}/`} className="block rounded-2xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">
                  {b.title}
                </p>
                <BookingStatusPill status={b.status} />
              </div>
              <p className="mt-2 text-[0.88rem]">
                {dayAndTime(formatIsoDay(b.pickupDate), b.pickupTime)} · {b.vehicle}
              </p>
              <p className="mt-1 text-[0.85rem] text-moss">
                {b.name} · +91 {b.phone} · {formatInr(b.total)}
              </p>
              <p className="mt-1 flex items-center gap-2 text-[0.8rem] text-moss">
                <span className="font-mono">{b.ref}</span> · Booked {formatDateTime(b.createdAt)}
                {b.needsAttention ? <AttentionTag /> : null}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
