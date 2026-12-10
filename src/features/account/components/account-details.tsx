"use client";

/**
 * "My details", `/account/details/` (CUSTOMER_ACCOUNTS.md, Phase 6): the customer's own name
 * and phone. The email is the login and can't be changed here. Bookings keep the name and
 * phone typed for each of them (decided 10 Dec 2026, option B), so nothing here changes them.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { ACCOUNT_PATHS, loginPath } from "@/config/account";
import { ArrowLeftIcon } from "@/ui/icons";
import type { CustomerView } from "../account.schema";
import { AccountRequestError, getCurrentCustomer, onAccountChange, saveMyDetails } from "../account-client";

const INPUT =
  "w-full rounded-lg border border-ink/15 bg-fog px-3.5 py-3 text-[0.98rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-alert";

export function AccountDetails() {
  const uid = useId();
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerView | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void getCurrentCustomer().then((c) => {
      if (!live) return;
      if (!c) return window.location.replace(loginPath(ACCOUNT_PATHS.details));
      setCustomer(c);
      setName(c.name ?? "");
      setPhone(c.phone ?? "");
    });
    const off = onAccountChange((c) => {
      if (!c && live) router.push("/");
    });
    return () => {
      live = false;
      off();
    };
  }, [router]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    setFailure(null);
    setSaved(false);
    try {
      const c = await saveMyDetails({ name, phone });
      setName(c.name ?? "");
      setPhone(c.phone ?? "");
      setSaved(true);
    } catch (err) {
      if (err instanceof AccountRequestError && Object.keys(err.fields).length) setErrors(err.fields);
      else setFailure(err instanceof AccountRequestError ? err.message : "Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <a href={ACCOUNT_PATHS.home} className="inline-flex items-center gap-2 self-start text-[0.92rem] font-medium text-river hover:text-ink">
      <ArrowLeftIcon /> My bookings
    </a>
  );

  if (!customer) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <div className="h-72 animate-pulse rounded-2xl bg-white/70" aria-busy />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {back}
      <form onSubmit={save} noValidate className="flex flex-col gap-4 rounded-tl-[1.75rem] rounded-br-[1.75rem] bg-white p-6 shadow-[0_24px_60px_-30px_rgb(8_44_41/0.35)] sm:p-8">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight font-semibold sm:text-[2rem]">My details</h1>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-moss">Your own name and phone. Each booking keeps the traveller details you typed for it.</p>
        </div>

        <p className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-name`} className="text-[0.85rem] font-medium">
            Your name
          </label>
          <input
            id={`${uid}-name`}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
            maxLength={100}
            autoComplete="name"
            aria-invalid={!!errors.name || undefined}
            className={INPUT}
          />
          {errors.name ? <span className="text-[0.82rem] text-alert">{errors.name}</span> : null}
        </p>

        <p className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-phone`} className="text-[0.85rem] font-medium">
            Mobile number
          </label>
          <input
            id={`${uid}-phone`}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setSaved(false);
            }}
            maxLength={20}
            autoComplete="tel"
            placeholder="+91"
            aria-invalid={!!errors.phone || undefined}
            className={INPUT}
          />
          {errors.phone ? <span className="text-[0.82rem] text-alert">{errors.phone}</span> : null}
        </p>

        <div className="flex flex-col gap-1.5">
          <span className="text-[0.85rem] font-medium">Email</span>
          <span className="rounded-lg border border-ink/10 bg-fog/60 px-3.5 py-3 text-[0.98rem] [overflow-wrap:anywhere]">{customer.email}</span>
          <span className="text-[0.82rem] text-moss">This is how you log in, so it can’t be changed here.</span>
        </div>

        {failure ? (
          <p role="alert" className="rounded-xl border border-alert/30 bg-alert/5 px-4 py-3 text-[0.9rem]">
            {failure}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="rounded-xl bg-jade/10 px-4 py-3 text-[0.9rem]">
            Saved.
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="w-full cursor-pointer rounded-xl bg-mandarin px-6 py-3.5 font-display font-semibold text-ink transition-transform hover:-translate-y-px disabled:cursor-wait disabled:opacity-60 sm:w-auto sm:self-start"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}
