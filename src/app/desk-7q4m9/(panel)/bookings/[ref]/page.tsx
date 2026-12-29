import type { Metadata } from "next";
import { packagePath } from "@/features/cab-booking/search";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { travellersLabel } from "@/features/bookings/travellers";
import { ADMIN_PATHS } from "@/config/admin";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { card } from "@/features/admin-shell/components/ui";
import { formatDateTime, formatIsoDay } from "@/features/admin-shell/format";
import { requirePermission } from "@/features/auth/server/guards";
import type { AdminBooking, AdminEmail, AdminPayment } from "@/features/bookings/bookings-admin.types";
import { AttentionTag, BookingStatusPill, dayAndTime } from "@/features/bookings/components/booking-status-pill";
import { getBooking } from "@/features/bookings/server/bookings-admin.service";
import { HandleProblem, KeepBooking, ResendEmail, StatusActions, TeamNote } from "@/features/bookings/components/booking-actions";
import { HistoryPanel } from "@/features/audit/components/history-panel";
import { hasPermission } from "@/server/auth/permissions";
import { ContactActions } from "@/features/enquiry/components/contact-actions";
import { cabsText } from "@/features/bookings/bookings.schema";
import { formatInr } from "@/features/experiences/format";
import { ApiError } from "@/server/utils/api-error";
import { ArrowLeftIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Booking" };

const EMAIL_LABELS: Record<string, string> = {
  booking_confirmed_customer: "Booking confirmed (customer)",
  booking_new_office: "New booking (office)",
  payment_late_office: "Paid, cab gone (office)",
  payment_late_customer: "Payment received, we'll call (customer)",
  payment_extra_office: "Paid twice: refund (office)",
  payment_extra_customer: "Extra payment refund (customer)",
  payment_check_office: "Payment needs checking (office)",
  cancel_request_office: "Customer asks to cancel (office)",
};

const PROBLEM_LABELS: Record<NonNullable<AdminPayment["problemKind"]>, string> = {
  late_cab_gone: "Paid after the hold ended; cab gone",
  extra_payment: "Paid twice",
  amount_mismatch: "Amount doesn't match",
  cancelled_booking: "Paid for a cancelled booking",
};

const PAYMENT_LABELS: Record<AdminPayment["status"], string> = {
  pending: "Pending",
  success: "Paid",
  failed: "Failed",
  user_dropped: "Closed the payment page",
  cancelled: "Cancelled",
};

/** <ADMIN_BASE>/bookings/:ref/: one booking. Needs cab_enquiries:view (BOOKING_AND_PAYMENT.md 7e). */
export default function BookingPage({ params }: { params: Promise<{ ref: string }> }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <BookingView params={params} />
    </Suspense>
  );
}

async function BookingView({ params }: { params: Promise<{ ref: string }> }) {
  const user = await requirePermission("cab_enquiries:view");
  const { ref } = await params;
  const b = await getBooking(user, ref).catch((error: unknown) => {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    throw error;
  });
  const d = b.details;
  const canEdit = hasPermission(user, "cab_enquiries:edit");

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={ADMIN_PATHS.bookings} className="inline-flex items-center gap-1.5 text-[0.9rem] text-moss hover:text-ink">
        <ArrowLeftIcon />
        Bookings
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.03em]">
          {b.title}
        </h1>
        <BookingStatusPill status={b.status} />
        {b.needsAttention ? <AttentionTag /> : null}
      </div>
      <p className="mt-1 text-moss">
        <span className="font-mono text-ink">{b.ref}</span> · {dayAndTime(formatIsoDay(b.pickupDate), b.pickupTime)} · Booked {formatDateTime(b.createdAt)}
      </p>
      {b.statusNote ? <p className="mt-3 max-w-3xl rounded-xl bg-fog px-4 py-3 text-[0.9rem]">{b.statusNote}</p> : null}

      {b.cancelRequest && b.status === "confirmed" ? (
        <section aria-labelledby="cancel-request" className="mt-5 flex max-w-3xl flex-col gap-3 rounded-2xl border border-alert/30 bg-alert/5 p-5">
          <div className="text-[0.95rem]">
            <h2 id="cancel-request" className="font-display text-[1.1rem] font-semibold">
              The customer asks to cancel
            </h2>
            <p className="mt-1 text-moss">Asked {formatDateTime(b.cancelRequest.at)}. The booking is still confirmed.</p>
            <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line">{b.cancelRequest.reason ? `“${b.cancelRequest.reason}”` : "No reason given."}</p>
          </div>
          {canEdit ? (
            <>
              <p className="text-[0.88rem] text-moss">To cancel it, use “Cancel booking…” below. Or:</p>
              <KeepBooking refId={b.ref} version={b.version} />
            </>
          ) : null}
        </section>
      ) : null}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-6">
          <Section title="Trip">
            <dl className="grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Trip">{b.label}</Item>
              {d.package ? (
                <Item label="Package" wide>
                  <a href={packagePath(d.package.slug)} target="_blank" rel="noopener noreferrer" className="text-river hover:underline">
                    {d.package.title}
                  </a>
                </Item>
              ) : null}
              {d.travellers ? (
                <Item label="Travellers">
                  {travellersLabel(d.travellers)}
                </Item>
              ) : null}
              {d.tour ? (
                <>
                  <Item label="Tour" wide>
                    <a href={`/tours/${d.tour.slug}/`} target="_blank" rel="noopener noreferrer" className="text-river hover:underline">
                      {d.tour.title}
                    </a>
                  </Item>
                  {d.tour.duration ? <Item label="Duration">{d.tour.duration}</Item> : null}
                  {d.tour.tier ? <Item label="Package type">{d.tour.tier}</Item> : null}
                  <Item label="Price">{formatInr(d.tour.unitPrice)} per person × {d.tour.people}</Item>
                </>
              ) : null}
              {d.experience ? (
                <>
                  <Item label="Experience" wide>
                    <a href={`/experiences/${d.experience.slug}/`} target="_blank" rel="noopener noreferrer" className="text-river hover:underline">
                      {d.experience.title}
                    </a>
                  </Item>
                  <Item label="Package">{d.experience.packageName}</Item>
                  <Item label="People">{d.experience.people}</Item>
                  {d.experience.cabs ? <Item label="Cabs">{cabsText(d.experience.cabs)}</Item> : null}
                  {d.experience.stock ? <Item label="Inventory">{`${d.experience.stock.qty} × ${d.experience.stock.name}${d.experience.stock.nights > 1 ? `, ${d.experience.stock.nights} nights` : ""}`}</Item> : null}
                  {d.experience.lines.length > 1 ? (
                    <Item label="Tickets" wide>
                      {d.experience.lines.map((l) => `${l.qty} × ${l.label}`).join(", ")}
                    </Item>
                  ) : null}
                </>
              ) : null}
              {d.vehicle ? (
                <Item label="Cab">
                  {d.vehicle.name} <span className="text-moss">({d.vehicle.category}, {d.vehicle.seats} seats)</span>
                </Item>
              ) : null}
              <Item label={d.experience ? "Date" : d.tour ? "Start date" : "Pickup"}>{dayAndTime(formatIsoDay(b.pickupDate), b.pickupTime)}</Item>
              {d.return ? <Item label="Return">{dayAndTime(formatIsoDay(d.return.date), d.return.time)}</Item> : null}
              {b.pickupAddress ? (
                <Item label="Pickup address" wide>
                  {b.pickupAddress}
                </Item>
              ) : null}
              {b.dropAddress ? (
                <Item label="Drop address" wide>
                  {b.dropAddress}
                </Item>
              ) : null}
              {b.flight ? <Item label="Flight">{b.flight}</Item> : null}
              {d.package || d.experience || d.tour ? null : (
                <>
                  <Item label="Included">{d.hours ? `${d.hours} hrs / ${d.km} km` : d.km ? `${d.km} km` : "Point to point"}</Item>
                  <Item label="Extra charges">
                    {[d.extraKm ? `₹${d.extraKm}/km` : "", d.extraHour ? `₹${d.extraHour}/hr` : ""].filter(Boolean).join(", ") || "—"}
                  </Item>
                </>
              )}
              {d.vehicle ? (
                <>
                  <Item label="Cab taken on">{d.days.map((day) => formatIsoDay(day)).join(", ")}</Item>
                  <Item label="Cab from">{d.area}</Item>
                </>
              ) : null}
              {b.notes ? (
                <Item label="Customer's note" wide>
                  <span className="whitespace-pre-line">{b.notes}</span>
                </Item>
              ) : null}
            </dl>
          </Section>

          <Section title="Customer">
            <dl className="grid gap-4 text-[0.95rem] sm:grid-cols-2">
              <Item label="Name">{b.name}</Item>
              <Item label="Phone">+91 {b.phone}</Item>
              <Item label="Email" wide>
                <span className="break-all">{b.email}</span>
              </Item>
            </dl>
            <div className="mt-5">
              <ContactActions phone={b.phone} email={b.email} subject={`Your booking ${b.ref}: ${b.title}, ${formatIsoDay(b.pickupDate)}`} />
            </div>
            <AccountBox account={b.account} />
          </Section>

          <Section title="Payments">
            {b.payments.length ? (
              <ul className="flex flex-col divide-y divide-ink/10">
                {b.payments.map((p) => (
                  <PaymentRow key={p.cfPaymentId} p={p} action={canEdit && p.problemKind && !p.handled ? <HandleProblem refId={b.ref} cfPaymentId={p.cfPaymentId} /> : null} />
                ))}
              </ul>
            ) : (
              <p className="text-[0.92rem] text-moss">No payment attempts yet.</p>
            )}
            {b.cfOrderId ? <p className="mt-4 text-[0.8rem] text-moss">Cashfree order {b.ref} (id {b.cfOrderId})</p> : null}
          </Section>

          <Section title="Emails">
            {b.emails.length ? (
              <ul className="flex flex-col divide-y divide-ink/10">
                {b.emails.map((e) => (
                  <EmailRow key={e.type} e={e} action={canEdit && e.status === "failed" ? <ResendEmail refId={b.ref} type={e.type} /> : null} />
                ))}
              </ul>
            ) : (
              <p className="text-[0.92rem] text-moss">No emails yet. They go out once the booking is paid.</p>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <Section title="Money">
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2.5 text-[0.95rem] tabular-nums">
              <dt className="text-moss">Fare</dt>
              <dd className="text-right">{formatInr(b.total)}</dd>
              {d.fareNote ? <dd className="col-span-2 -mt-1.5 text-right text-[0.8rem] text-moss">{d.fareNote}</dd> : null}
              <dt className="text-moss">{b.payMode === "part" ? `Online (${d.partPercent}% advance)` : "Online (full fare)"}</dt>
              <dd className="text-right font-semibold">{formatInr(b.payNow)}</dd>
              {b.balance > 0 || d.vehicle ? (
                <>
                  <dt className="text-moss">{d.tour ? "Balance to collect" : "Driver collects"}</dt>
                  <dd className="text-right">{formatInr(b.balance)}</dd>
                </>
              ) : null}
            </dl>
            <p className="mt-4 border-t border-ink/10 pt-4 text-[0.85rem] text-moss">
              {b.status === "confirmed" || b.status === "completed"
                ? `Paid online ${formatDateTime(b.confirmedAt)}.`
                : b.status === "pending_payment"
                  ? `Waiting for payment until ${formatDateTime(b.holdUntil)}.`
                  : b.status === "cancelled"
                    ? `Cancelled ${formatDateTime(b.cancelledAt)}.`
                    : "Not paid in time; the cab was released."}{" "}
              {d.experience || d.tour || !d.freeCancelHours ? "" : `Free cancellation up to ${d.freeCancelHours} hours before pickup.`}
            </p>
          </Section>

          <Section title="Status">
            {canEdit ? (
              <StatusActions refId={b.ref} version={b.version} status={b.status} waiting={b.status === "pending_payment"} />
            ) : (
              <p className="text-[0.88rem] text-moss">You can view bookings but not change them. Ask an admin for edit access.</p>
            )}
          </Section>

          <Section title="Team note">
            {canEdit ? (
              <TeamNote key={b.version} refId={b.ref} version={b.version} note={b.adminNote ?? ""} />
            ) : (
              <p className="text-[0.92rem] whitespace-pre-line">{b.adminNote || <span className="text-moss">No note.</span>}</p>
            )}
          </Section>

          <Section title="Timeline">
            <Timeline b={b} />
          </Section>

          <HistoryPanel user={user} type="booking" id={b.id} />
          <p className="px-1 text-[0.8rem] text-moss">Last updated {formatDateTime(b.updatedAt)}</p>
        </div>
      </div>
    </div>
  );
}

function PaymentRow({ p, action }: { p: AdminPayment; action: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium tabular-nums">
          {formatInr(p.amount)} <span className="font-normal text-moss">· {PAYMENT_LABELS[p.status]}</span>
          {p.confirmedBooking ? <span className="ml-2 rounded-full bg-jade/50 px-2 py-0.5 text-[0.75rem] font-semibold text-river-deep">Confirmed the booking</span> : null}
        </p>
        <p className="text-[0.85rem] text-moss">{formatDateTime(p.paidAt ?? p.createdAt)}</p>
      </div>
      <p className="text-[0.82rem] text-moss">
        {[p.method?.replace(/_/g, " "), `Cashfree payment ${p.cfPaymentId}`, p.bankReference ? `bank ref ${p.bankReference}` : ""].filter(Boolean).join(" · ")}
      </p>
      {p.problemKind ? (
        <div className={`mt-1 rounded-xl px-4 py-3 text-[0.88rem] ${p.handled ? "bg-fog" : "border border-alert/30 bg-alert/5"}`}>
          <p className="font-semibold">{PROBLEM_LABELS[p.problemKind]}</p>
          {p.problem ? <p className="mt-0.5">{p.problem}</p> : null}
          {p.handled ? (
            <p className="mt-1.5 text-moss">
              Handled {formatDateTime(p.handled.at)}
              {p.handled.by ? ` by ${p.handled.by}` : ""}
              {p.handled.note ? `: ${p.handled.note}` : ""}
            </p>
          ) : null}
          {action}
        </div>
      ) : p.status === "failed" && p.message ? (
        <p className="text-[0.82rem] text-moss">{p.message}</p>
      ) : null}
    </li>
  );
}

function EmailRow({ e, action }: { e: AdminEmail; action: React.ReactNode }) {
  const tone = e.status === "sent" ? "text-river" : e.status === "failed" ? "text-alert font-semibold" : "text-moss";
  return (
    <li className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{EMAIL_LABELS[e.type] ?? e.type}</p>
        <p className={`text-[0.85rem] ${tone}`}>
          {e.status === "sent" ? `Sent ${formatDateTime(e.sentAt)}` : e.status === "failed" ? `Failed after ${e.attempts} tries` : e.status === "skipped" ? "Not sent" : "Sending…"}
        </p>
      </div>
      {e.recipient ? <p className="text-[0.82rem] break-all text-moss">To {e.recipient}</p> : null}
      {e.status !== "sent" && e.lastError ? <p className="text-[0.82rem] text-moss">{e.lastError}</p> : null}
      {action}
    </li>
  );
}

/** What happened, in order: built from the booking, its payments and its emails. */
function Timeline({ b }: { b: AdminBooking }) {
  const events: { at: string; text: string }[] = [{ at: b.createdAt, text: b.details.vehicle ? "Booked; cab held while paying" : "Booked; waiting for payment" }];
  for (const p of b.payments) {
    events.push({ at: p.paidAt ?? p.createdAt, text: `Payment ${PAYMENT_LABELS[p.status].toLowerCase()} (${formatInr(p.amount)}${p.method ? `, ${p.method.replace(/_/g, " ")}` : ""})` });
    if (p.handled) events.push({ at: p.handled.at, text: `Problem handled${p.handled.by ? ` by ${p.handled.by}` : ""}` });
  }
  if (b.confirmedAt) events.push({ at: b.confirmedAt, text: "Confirmed" });
  for (const e of b.emails) if (e.status === "sent" && e.sentAt) events.push({ at: e.sentAt, text: `Email sent: ${EMAIL_LABELS[e.type] ?? e.type}` });
  if (b.cancelledAt) events.push({ at: b.cancelledAt, text: "Cancelled" });
  events.sort((x, y) => x.at.localeCompare(y.at));

  return (
    <ol className="flex flex-col gap-3 border-l border-ink/15 pl-4 text-[0.88rem]">
      {events.map((ev, i) => (
        <li key={i} className="relative">
          <span aria-hidden="true" className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-river" />
          <p>{ev.text}</p>
          <p className="text-[0.8rem] text-moss">{formatDateTime(ev.at)}</p>
        </li>
      ))}
    </ol>
  );
}

/**
 * The customer account behind the booking (CUSTOMER_ACCOUNTS.md, Phase 7, option A: no
 * separate Customers list). View only: staff never change a customer's login.
 */
function AccountBox({ account }: { account: AdminBooking["account"] }) {
  if (!account) {
    return (
      <p className="mt-5 border-t border-ink/10 pt-4 text-[0.85rem] text-moss">
        Booked as a guest, before customer accounts. It joins the customer’s account when they log in with this email.
      </p>
    );
  }
  const own = [account.name, account.phone ? `+91 ${account.phone}` : null].filter(Boolean).join(" · ");
  const others = account.bookings - 1;
  return (
    <div className="mt-5 border-t border-ink/10 pt-4">
      <h3 className="text-[0.82rem] text-moss">Customer account</h3>
      <p className="mt-1 text-[0.95rem]">
        <span className="break-all">{account.email}</span>
        <span className="text-moss"> · logged in by email code</span>
      </p>
      <p className="mt-0.5 text-[0.85rem] text-moss">
        {own ? `Their own details: ${own}. ` : ""}Account since {formatDateTime(new Date(account.since))}
        {account.lastLoginAt ? `, last login ${formatDateTime(new Date(account.lastLoginAt))}` : ""}.
      </p>
      {others > 0 ? (
        <Link href={`${ADMIN_PATHS.bookings}?status=all&q=${encodeURIComponent(account.email)}`} className="mt-2 inline-block text-[0.9rem] font-medium text-river underline underline-offset-4 hover:text-ink">
          All {account.bookings} bookings of this customer
        </Link>
      ) : (
        <p className="mt-2 text-[0.85rem] text-moss">This is their only booking.</p>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `s-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={`${card} p-6`}>
      <h2 id={id} className="label mb-4 text-moss">
        {title}
      </h2>
      {children}
    </section>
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
