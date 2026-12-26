"use client";

/**
 * /account/: My bookings (CUSTOMER_ACCOUNTS.md, Phase 5). Upcoming / Past / Cancelled, one
 * card per booking, read in the browser from `GET /api/account/bookings/` (the page itself
 * is static). Logged out → the login page, coming back here.
 * A card opens the booking's own page in the account (Phase 6).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCOUNT_PATHS, loginPath } from "@/config/account";
import { ArrowRightIcon, LogoutIcon, UserIcon } from "@/ui/icons";
import type { CustomerView } from "../account.schema";
import type { AccountBookingCard, AccountBookingTab } from "../account-bookings.types";
import { formatClock, moneyLine, STATUS, whenText } from "../booking-format";
import { fetchMyBookings, firstName, getCurrentCustomer, logoutCustomer, onAccountChange } from "../account-client";

const TABS: { id: AccountBookingTab; label: string; empty: string }[] = [
  { id: "upcoming", label: "Upcoming", empty: "No upcoming trips." },
  { id: "past", label: "Past", empty: "No past trips yet." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled bookings." },
];

export function AccountHome() {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerView | null>(null);
  const [bookings, setBookings] = useState<AccountBookingCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<AccountBookingTab>("upcoming");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const toLogin = () => window.location.replace(loginPath(ACCOUNT_PATHS.home));
    void getCurrentCustomer().then(async (c) => {
      if (!live) return;
      if (!c) return toLogin();
      setCustomer(c);
      try {
        const list = await fetchMyBookings();
        if (!live) return;
        setBookings(list);
        // Nothing coming up but something before: open on Past.
        if (!list.some((b) => b.tab === "upcoming") && list.some((b) => b.tab === "past")) setTab("past");
      } catch {
        if (live) setLoadError(true);
      }
    });
    // Logged out here or in the header menu: leave the page.
    const off = onAccountChange((c) => {
      if (!c && live) router.push("/");
    });
    return () => {
      live = false;
      off();
    };
  }, [router]);

  if (!customer) {
    return <div className="h-72 animate-pulse rounded-tl-[1.75rem] rounded-br-[1.75rem] bg-white/70" aria-busy />;
  }

  const shown = bookings?.filter((b) => b.tab === tab) ?? [];
  const count = (id: AccountBookingTab) => bookings?.filter((b) => b.tab === id).length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-display text-[1.9rem] leading-tight font-semibold sm:text-[2.3rem]">My bookings</h1>
          <p className="mt-1 text-[0.95rem] text-moss">
            Hi, {firstName(customer)} · <span className="[overflow-wrap:anywhere]">{customer.email}</span>
          </p>
        </div>
        <div className="flex gap-2">
        <a href={ACCOUNT_PATHS.details} className="inline-flex items-center gap-2 rounded-xl border border-ink/15 px-4 py-2.5 text-[0.92rem] font-medium transition-colors hover:border-ink">
          <UserIcon /> My details
        </a>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await logoutCustomer(); // the listener above leaves the page
            } catch {
              setError("Couldn’t log out. Please try again.");
              setBusy(false);
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-ink/15 px-4 py-2.5 text-[0.92rem] font-medium transition-colors hover:border-ink disabled:cursor-wait disabled:opacity-60"
        >
          <LogoutIcon />
          {busy ? "Logging out…" : "Log out"}
        </button>
        </div>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem]">
          {error}
        </p>
      ) : null}

      <div role="tablist" aria-label="Bookings" className="flex gap-1 self-start rounded-full bg-white p-1 shadow-[0_8px_24px_-16px_rgb(8_44_41/0.35)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className="cursor-pointer rounded-full px-4 py-2 text-[0.92rem] font-medium text-moss transition-colors hover:text-ink aria-selected:bg-ink aria-selected:text-fog max-[380px]:px-3"
          >
            {t.label}
            {bookings && count(t.id) ? <span className="ml-1.5 tabular-nums opacity-70">{count(t.id)}</span> : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex flex-col gap-3">
        {loadError ? (
          <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.92rem]">
            We couldn’t load your bookings just now. Please reload the page.
          </p>
        ) : !bookings ? (
          [0, 1].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/70" aria-busy />)
        ) : shown.length ? (
          shown.map((b) => <BookingCard key={b.ref} booking={b} />)
        ) : (
          <Empty text={TABS.find((t) => t.id === tab)!.empty} />
        )}
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-white p-6 text-[0.95rem] leading-relaxed text-moss sm:p-8">
      <p className="font-medium text-ink">{text}</p>
      <p className="mt-1">
        Plan one: browse{" "}
        <Link href="/tours/" className="font-medium text-river underline underline-offset-4 hover:text-ink">
          tours
        </Link>{" "}
        or{" "}
        <Link href="/cars/" className="font-medium text-river underline underline-offset-4 hover:text-ink">
          book a cab
        </Link>
        . Bookings you make with this email show here.
      </p>
    </div>
  );
}

function BookingCard({ booking: b }: { booking: AccountBookingCard }) {
  const status = STATUS[b.status];
  const when = whenText(b);
  const details = [b.item, b.people].filter(Boolean).join(" · ");
  return (
    <a
      href={`${ACCOUNT_PATHS.booking}${b.ref}/`}
      className={`group flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-[0_12px_32px_-24px_rgb(8_44_41/0.4)] transition-transform hover:-translate-y-0.5 sm:p-6 ${b.tab === "upcoming" ? "" : "opacity-90"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-[0.8rem] font-medium tracking-wide text-moss">{b.label}</span>
        <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${b.status === "confirmed" ? "font-medium text-ink" : "text-moss"}`}>
          <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />
          {status.label}
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="font-display text-[1.15rem] leading-snug font-semibold sm:text-[1.25rem]">{b.title}</h2>
        {details ? <p className="mt-0.5 text-[0.9rem] text-moss">{details}</p> : null}
      </div>
      <p className="text-[0.95rem]">{when}</p>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-t border-ink/8 pt-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[0.92rem] font-medium tabular-nums">{moneyLine(b)}</span>
          {b.cancelRequestedAt ? <span className="text-[0.82rem] text-moss">You asked to cancel. We’ll contact you.</span> : null}
          {b.holdUntil ? <span className="text-[0.82rem] text-moss">Held for you until {formatClock(b.holdUntil)}</span> : null}
        </div>
        <span className="flex items-center gap-3 text-[0.85rem] text-moss">
          <span className="font-mono tracking-wide">{b.ref}</span>
          <span className="inline-flex items-center gap-1 font-medium text-river group-hover:text-ink">
            View <ArrowRightIcon />
          </span>
        </span>
      </div>
    </a>
  );
}
