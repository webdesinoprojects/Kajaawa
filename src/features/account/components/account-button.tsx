"use client";

/**
 * The header's account button (decided 10 Dec 2026, option A).
 * - Logged out: a person icon (plus "My bookings" from 1024px up) → the login page,
 *   coming back to the page the customer was on.
 * - Logged in: a filled circle with their first letter (plus their first name from 1024px
 *   up) → a small menu: My bookings, Log out.
 * The pages are static, so who is logged in is asked after the page loads.
 */
import * as Popover from "@radix-ui/react-popover";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCOUNT_PATHS, loginPath } from "@/config/account";
import { LogoutIcon, UserIcon } from "@/ui/icons";
import type { CustomerView } from "../account.schema";
import { firstName, getCurrentCustomer, logoutCustomer, onAccountChange } from "../account-client";

// Icon only (a round button like search) until 1024px, where the words fit.
const TRIGGER =
  "flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-xl transition-colors hover:bg-ink/8 lg:px-2.5 max-[399px]:h-9 max-[399px]:min-w-9 max-[359px]:h-8 max-[359px]:min-w-8 max-[359px]:text-lg";
const LABEL = "hidden font-display text-[0.95rem] leading-5 font-medium lg:inline";
const ITEM = "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[0.95rem] transition-colors hover:bg-ink/6 disabled:cursor-wait disabled:opacity-60";

export function AccountButton() {
  const router = useRouter();
  // undefined = not known yet (drawn as logged out, the most common case, so nothing jumps).
  const [customer, setCustomer] = useState<CustomerView | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void getCurrentCustomer().then((c) => live && setCustomer(c));
    const off = onAccountChange(setCustomer);
    return () => {
      live = false;
      off();
    };
  }, []);

  if (!customer) {
    return (
      <a
        href={ACCOUNT_PATHS.login}
        onClick={(e) => {
          // Come back to this page after logging in (read at click time, so it's always current).
          e.currentTarget.href = loginPath(window.location.pathname + window.location.search);
        }}
        aria-label="My bookings: log in"
        className={TRIGGER}
      >
        <UserIcon />
        <span className={LABEL}>My bookings</span>
      </a>
    );
  }

  const name = firstName(customer);
  const initial = (name[0] ?? "?").toUpperCase();
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label={`Your account: ${name}`} className={TRIGGER}>
        <span aria-hidden className="grid size-7 place-items-center rounded-full bg-river font-display text-[0.85rem] font-semibold text-fog max-[359px]:size-6 max-[359px]:text-[0.75rem]">
          {initial}
        </span>
        <span className={`${LABEL} max-w-32 truncate`}>{name}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[70] w-64 rounded-tl-[1.25rem] rounded-br-[1.25rem] bg-white p-2 text-ink shadow-[0_24px_60px_-20px_rgb(8_44_41/0.45)] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]"
        >
          <p className="truncate px-3 pt-2 pb-2.5 text-[0.82rem] text-moss" title={customer.email}>
            {customer.email}
          </p>
          <a href={ACCOUNT_PATHS.home} className={ITEM}>
            <UserIcon className="text-lg text-moss" />
            My bookings
          </a>
          <a href={ACCOUNT_PATHS.details} className={ITEM}>
            <UserIcon className="text-lg text-moss" />
            My details
          </a>
          <button
            type="button"
            disabled={busy}
            className={ITEM}
            onClick={async () => {
              setBusy(true);
              try {
                await logoutCustomer();
                setOpen(false);
                // The account pages need a login; elsewhere, stay where you are.
                if (window.location.pathname.startsWith(ACCOUNT_PATHS.home)) router.push("/");
              } catch {
                // Still logged in: leave the menu open so they can try again.
              } finally {
                setBusy(false);
              }
            }}
          >
            <LogoutIcon className="text-lg text-moss" />
            {busy ? "Logging out…" : "Log out"}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
