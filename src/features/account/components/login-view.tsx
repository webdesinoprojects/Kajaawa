"use client";

/**
 * The login page's content. Someone already logged in goes straight on. Afterwards the
 * customer goes back to `?next=` (a page on this site), or to their account.
 */
import { useEffect, useState } from "react";
import { ACCOUNT_PATHS } from "@/config/account";
import { getCurrentCustomer, safeNextPath } from "../account-client";
import { CodeLogin } from "./code-login";

function nextPath(): string {
  return safeNextPath(new URLSearchParams(window.location.search).get("next"), ACCOUNT_PATHS.home);
}

export function LoginView() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let live = true;
    void getCurrentCustomer().then((customer) => {
      if (!live) return;
      if (customer) window.location.replace(nextPath());
      else setChecking(false);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="rounded-tl-[1.75rem] rounded-br-[1.75rem] bg-white p-6 shadow-[0_24px_60px_-30px_rgb(8_44_41/0.35)] sm:p-8">
      <h1 className="font-display text-[1.75rem] leading-tight font-semibold sm:text-[2rem]">My bookings</h1>
      <p className="mt-2 mb-6 text-[0.98rem] leading-relaxed text-moss">Log in with the email you booked with to see your bookings. We’ll email you a one-time code; no password needed.</p>
      {checking ? (
        <div className="flex flex-col gap-4" aria-busy>
          <div className="h-[4.6rem] animate-pulse rounded-lg bg-fog" />
          <div className="h-13 animate-pulse rounded-xl bg-fog" />
        </div>
      ) : (
        <CodeLogin onDone={() => window.location.assign(nextPath())} />
      )}
    </div>
  );
}
