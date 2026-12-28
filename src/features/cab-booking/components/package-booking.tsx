"use client";

/**
 * The package page's booking side: "Choose your cab" (price per cab for the
 * whole trip), a booking card that stays in view (right column on desktop, a
 * bar at the bottom on phones), and two dialogs:
 *  - Book Now (compact, like the cab "Review booking": two columns on desktop):
 *    the package, cab, travel date and pickup time, adults and children; name, phone,
 *    email and pickup point; full or part (30%) payment in the bar at the bottom. More adults than seats asks
 *    for a bigger cab or a custom trip. Pay saves the booking (the server prices it),
 *    holds the cab for every day of the package and opens Cashfree's checkout; the
 *    balance of a part payment is paid to the driver at pickup (BOOKING_AND_PAYMENT.md 7f).
 *  - Customize Package: what they want to change, sent to us on WhatsApp.
 * Both open as drawers.
 */
import { NO_SPIN } from "@/ui/no-spin";
import { PayButton } from "@/ui/pay-button";
import { revealFirstError } from "@/ui/reveal-error";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FEW_LEFT } from "@/features/cab-booking/stock-pools";
import { BookingEmail, bookingEmailProblem, ConfirmationLine, useBookingAccount } from "@/features/account/components/booking-email";
import type { CabSettings, Vehicle } from "@/content/cab-booking/schema";
import { checkGuests, guestCount, GuestFields, useGuests } from "@/features/bookings/components/guest-fields";
import { newSubmissionId, startCheckout } from "@/features/bookings/start-checkout";
import { CARD_PRICE, formatInr } from "@/features/experiences/format";
import { PhoneIcon, WhatsAppIcon } from "@/ui/icons";
import { CabPicture } from "./cab-picture";
import { Drawer, DRAWER_BODY } from "./drawer";
import { ChoiceField, useNow, WhenField } from "./fields";
import { defaultPickup, pickupProblem, serviceHoursMessage, type When } from "../rules";

export type PackageOption = { vehicle: Vehicle; price: number; part: number };

type Props = {
  /** The package's page address, sent to the booking API. */
  slug: string;
  title: string;
  badge: string;
  start: string;
  options: PackageOption[];
  settings: CabSettings;
  /** Off: no "Book now"; the package only takes a query ("Send query"). */
  onlineBooking?: boolean;
  /** Server-rendered package details shown under "Choose your cab". */
  children: React.ReactNode;
};

export function PackageBooking({ slug, title, badge, start, options, settings, onlineBooking: allowed = true, children }: Props) {
  // With no price there is nothing to book online, only to ask about.
  const onlineBooking = allowed && options.length > 0;
  const [picked, setPicked] = useState(options[0]?.vehicle.id ?? "");
  const [dialog, setDialog] = useState<null | "book" | "custom">(null);
  const opt = options.find((o) => o.vehicle.id === picked) ?? options[0];
  const s = settings;
  const tel = `tel:${s.phone.replace(/[^0-9+]/g, "")}`;

  return (
    <div className="grid gap-12 pb-16 lg:grid-cols-12 lg:gap-12 lg:pb-0">
      <div className="flex min-w-0 flex-col gap-10 lg:col-span-8">
        {options.length ? (
          <section aria-labelledby="cab-title" className="flex flex-col gap-5">
            <h2 id="cab-title" className="font-display text-[1.6rem] font-bold tracking-[-0.02em]">
              Choose your cab
            </h2>
            <div role="radiogroup" aria-labelledby="cab-title" className="grid gap-3 sm:grid-cols-2">
              {options.map((o) => (
                <button
                  key={o.vehicle.id}
                  type="button"
                  role="radio"
                  aria-checked={picked === o.vehicle.id}
                  onClick={() => setPicked(o.vehicle.id)}
                  className="group flex cursor-pointer items-center gap-4 rounded-xl border border-ink/12 bg-fog p-4 text-left transition-colors hover:border-ink/40 aria-checked:border-ink aria-checked:bg-ink aria-checked:text-fog"
                >
                  <CabPicture vehicle={o.vehicle} className="aspect-[4/3] w-20 shrink-0 overflow-hidden" />
                  {/* The price has its own line: beside the name it covered it when two cards share a row (28 Dec 2026). */}
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display leading-snug font-semibold [overflow-wrap:anywhere]">{o.vehicle.name}</span>
                    <span className="text-[0.82rem] opacity-70">
                      {o.vehicle.category} · {o.vehicle.seats} seats · {o.vehicle.ac ? "AC" : "Non AC"}
                    </span>
                    <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                      <span className="font-mono text-[1.05rem] font-semibold tabular-nums">{formatInr(o.price)}</span>
                      <span className="text-[0.75rem] opacity-70">per cab</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[0.88rem] text-moss">Price is for the whole cab for the full trip, not per person.</p>
          </section>
        ) : null}
        {children}
      </div>

      {/* Booking card: right column (desktop), bottom bar (phones). */}
      <aside className="lg:col-span-4">
        <div className="hidden flex-col gap-5 rounded-2xl bg-river-deep p-6 text-fog lg:sticky lg:top-[calc(var(--header-h)+1rem)] lg:flex">
          <span className="self-start rounded-full bg-jade px-3 py-0.5 font-mono text-[0.78rem] font-semibold text-river-deep">{badge}</span>
          {opt ? (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-[0.82rem] text-fog/60">Package price · {opt.vehicle.name}</span>
                <span className={CARD_PRICE}>{formatInr(opt.price)}</span>
                <span className="text-[0.8rem] text-fog/60">per cab, for the full trip</span>
              </div>
              <p className="text-[0.88rem] text-fog/75">Pickup: {start}</p>
              {onlineBooking ? (
                <button type="button" onClick={() => setDialog("book")} className="cursor-pointer rounded-xl bg-mandarin px-5 py-3.5 font-display font-semibold text-ink transition-[translate,scale] duration-200 ease-out-expo hover:-translate-y-px active:scale-[0.97]">
                  Book now
                </button>
              ) : null}
            </>
          ) : (
            <p className="text-fog/80">Price on request. Send us your query and we will send you a quote.</p>
          )}
          <button
            type="button"
            onClick={() => setDialog("custom")}
            className={`cursor-pointer rounded-xl px-5 py-3.5 font-display font-semibold transition-[translate,scale,background-color,color] duration-200 active:scale-[0.97] ${
              onlineBooking ? "border border-fog/30 hover:bg-fog hover:text-ink" : "bg-mandarin text-ink hover:-translate-y-px"
            }`}
          >
            {onlineBooking ? "Customize package" : "Send query"}
          </button>
          <div className="flex gap-2 border-t border-white/10 pt-4">
            <a href={tel} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2.5 text-[0.88rem] font-medium hover:bg-white/10">
              <PhoneIcon />
              Call
            </a>
            {s.whatsapp ? (
              <a href={waLink(s.whatsapp, `Hello, I want to enquire about ${title}`)} target="_blank" rel="noopener" className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2.5 text-[0.88rem] font-medium hover:bg-white/10">
                <WhatsAppIcon />
                WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] short:bottom-[calc(3.25rem+env(safe-area-inset-bottom,0px))] z-30 flex items-center gap-3 border-t border-ink/10 bg-fog/95 px-4 py-3 backdrop-blur md:bottom-0 md:pr-40 md:pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] lg:hidden">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.75rem] text-moss">{opt ? `${opt.vehicle.name} · per cab` : "Price on request"}</span>
          {opt ? <span className="font-mono text-[1.15rem] font-semibold tabular-nums">{formatInr(opt.price)}</span> : null}
        </span>
        <button
          type="button"
          onClick={() => setDialog("custom")}
          className={`cursor-pointer rounded-xl px-4 py-3 text-[0.9rem] font-semibold active:scale-[0.97] ${onlineBooking ? "border border-ink/20" : "flex-1 bg-mandarin px-5 font-display text-ink"}`}
        >
          {onlineBooking ? "Customize" : "Send query"}
        </button>
        {opt && onlineBooking ? (
          <button type="button" onClick={() => setDialog("book")} className="cursor-pointer rounded-xl bg-mandarin px-5 py-3 font-display font-semibold text-ink">
            Book now
          </button>
        ) : null}
      </div>

      <Drawer open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)} tall={dialog === "book"} extraWide={dialog === "book"} title={dialog === "custom" ? (onlineBooking ? "Customize this package" : "Send your query") : "Book now"}>
        {dialog === "book" && opt && onlineBooking ? (
          <BookForm slug={slug} title={title} badge={badge} start={start} options={options} picked={opt} onPick={setPicked} settings={s} onCustomize={() => setDialog("custom")} />
        ) : dialog === "custom" ? (
          <CustomForm title={title} settings={s} />
        ) : null}
      </Drawer>
    </div>
  );
}

const waLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

const INPUT = "w-full min-w-0 rounded-lg border border-ink/15 bg-cloud px-3 py-2 text-[1rem] md:text-[0.92rem] placeholder:text-moss/50 focus:border-ink focus:outline-none aria-invalid:border-mandarin";

function Input({ label, name, required, wide, error, placeholder, ...rest }: { label: string; name: string; required?: boolean; wide?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const inside = placeholder ?? `${label}${required ? " *" : ""}`;
  return (
    <p className={`flex min-w-0 flex-col gap-1 ${wide ? "col-span-2" : ""}`}>
      <label htmlFor={`pk-${name}`} className="sr-only">
        {label}
      </label>
      <input id={`pk-${name}`} name={name} placeholder={inside} aria-invalid={!!error || undefined} className={`${NO_SPIN} ${INPUT}`} {...rest} />
      {error ? <span className="text-[0.82rem] text-mandarin">{error}</span> : null}
    </p>
  );
}

const validContact = (f: FormData) => {
  const get = (k: string) => String(f.get(k) ?? "").trim();
  const e: Record<string, string> = {};
  if (!get("name")) e.name = "Please enter your name.";
  if (!/^(\+?91)?[6-9]\d{9}$/.test(get("phone").replace(/[\s-]/g, ""))) e.phone = "Please enter a valid 10-digit mobile number.";
  if (get("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) e.email = "Please enter a valid email address.";
  return e;
};

/** Form field ← booking API field. */
const FIELD_OF: Record<string, string> = { "customer.name": "name", "customer.phone": "phone", "customer.email": "email", "customer.pickupAddress": "pickup", pickup: "when", adults: "adults", children: "children" };

function BookForm({ slug, title, badge, start, options, picked, onPick, settings: s, onCustomize }: { slug: string; title: string; badge: string; start: string; options: PackageOption[]; picked: PackageOption; onPick: (id: string) => void; settings: CabSettings; onCustomize: () => void }) {
  const now = useNow();
  const [whenPick, setWhen] = useState<When | null>(null);
  const when = whenPick ?? (now ? defaultPickup(s, now) : null);
  const [mode, setMode] = useState<"part" | "full">("part");
  // The Travellers and Children boxes: they can be emptied and typed over;
  // an empty Travellers box is caught when Pay is pressed (client request, 19 Dec 2026).
  const guests = useGuests({ adults: 2, children: 0 });
  const adults = guestCount(guests.adults);
  const children = guestCount(guests.children);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [hoursMsg, setHoursMsg] = useState(false);
  const router = useRouter();
  // One id per attempt: a double click or a retry gets the same booking back.
  const submissionId = useRef(newSubmissionId());
  const formRef = useRef<HTMLFormElement>(null);
  const account = useBookingAccount(formRef);
  const tooMany = adults > picked.vehicle.seats;
  const bigger = options.find((o) => o.vehicle.seats >= adults);
  const left = usePackageStock(slug, when?.date ?? null);
  const leftOf = (id: string) => left?.date === when?.date ? left?.cabs[id] : undefined;
  const pickedLeft = leftOf(picked.vehicle.id);

  return (
    <form
      ref={formRef}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "").trim();
        const next = validContact(f);
        const emailProblem = bookingEmailProblem(account);
        if (emailProblem) next.email = emailProblem;
        if (!get("pickup")) next.pickup = "Please enter your pickup point.";
        Object.assign(next, checkGuests(guests));
        const problem = when ? pickupProblem(when, "sightseeing", s) : "Please choose a travel date.";
        if (problem) next.when = problem;
        setErrors(next);
        setFailure(null);
        if (Object.keys(next).length || tooMany || !when) {
          revealFirstError(e.currentTarget);
          return;
        }
        setBusy(true);
        const result = await startCheckout({
          kind: "taxi_package",
          submissionId: submissionId.current,
          package: slug,
          vehicle: picked.vehicle.id,
          payMode: mode,
          pickup: when,
          adults,
          children,
          customer: { name: get("name"), phone: get("phone"), email: get("email"), pickupAddress: get("pickup") },
        });
        if (result.kind === "redirecting") return;
        if (result.kind === "paid") return void router.replace(`/booking/${result.ref}/`);
        if (result.newAttempt) submissionId.current = newSubmissionId();
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(result.fields)) if (FIELD_OF[k]) mapped[FIELD_OF[k]] = v;
        setErrors(mapped);
        const allInline = Object.keys(mapped).length > 0 && Object.keys(mapped).length === Object.keys(result.fields).length;
        setFailure(allInline ? null : result.message);
        setBusy(false);
        if (Object.keys(mapped).length) revealFirstError(formRef.current);
      }}
    >
      <div className={DRAWER_BODY}>
        <div className="flex flex-col gap-2.5 px-3 py-2.5 md:grid md:grid-cols-2 md:items-start md:gap-x-4 md:px-5 md:py-4">
          {/* The trip */}
          <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-display text-[1.05rem] font-semibold tracking-[-0.01em]">{title}</p>
                <p className="text-[0.85rem] text-moss">
                  {badge} · Pickup: {start}
                </p>
              </div>
              {/* The package's starting price, as the tour form shows its own (client request, 19 Dec 2026). */}
              <div className="flex shrink-0 flex-col items-end text-right">
                <span className="text-[0.72rem] text-moss">From</span>
                <span className="font-mono text-[1.05rem] leading-tight font-semibold tabular-nums">{formatInr(Math.min(...options.map((o) => o.price)))}</span>
                <span className="text-[0.72rem] text-moss">per cab, full trip</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-ink/10 pt-2">
              <div className="col-span-2">
                <ChoiceField
                  label="Cab"
                  value={picked.vehicle.id}
                  onChange={onPick}
                  options={options.map((o) => ({ value: o.vehicle.id, label: `${o.vehicle.name} · ${o.vehicle.seats} seats · ${formatInr(o.price)}${stockNote(leftOf(o.vehicle.id))}` }))}
                />
                {pickedLeft === 0 ? (
                  <span className="mt-1 block text-[0.82rem] text-mandarin">
                    {picked.vehicle.name} has no cab free on this date. Choose another cab or date, or{" "}
                    <button type="button" onClick={onCustomize} className="cursor-pointer font-semibold underline underline-offset-4">
                      send a query
                    </button>
                    .
                  </span>
                ) : pickedLeft !== undefined && pickedLeft <= FEW_LEFT ? (
                  <span className="mt-1 inline-block rounded-full bg-[#fdebd3] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">Only {pickedLeft} left for this date</span>
                ) : null}
              </div>
              <div className="col-span-2 flex flex-col gap-1">
                <WhenField label="Travel date & pickup time" value={when} onChange={setWhen} service="sightseeing" settings={s} onOutOfHours={() => setHoursMsg(true)} />
                {errors.when || hoursMsg ? <span className="text-[0.82rem] text-mandarin">{errors.when ?? serviceHoursMessage(s)}</span> : null}
              </div>
              <GuestFields idPrefix="pk" guests={guests} max={{ adults: 40, children: 20 }} errors={errors} />
              {tooMany ? (
                <p className="col-span-2 rounded-lg bg-mandarin/15 px-3 py-2 text-[0.85rem]">
                  {picked.vehicle.name} seats {picked.vehicle.seats}.{" "}
                  {bigger ? (
                    <button type="button" onClick={() => onPick(bigger.vehicle.id)} className="cursor-pointer font-semibold underline underline-offset-4">
                      Switch to {bigger.vehicle.name}
                    </button>
                  ) : null}
                  {bigger ? " or " : ""}
                  <button type="button" onClick={onCustomize} className="cursor-pointer font-semibold underline underline-offset-4">
                    customize the trip
                  </button>
                  .
                </p>
              ) : null}
            </div>
          </section>

          {/* Traveller */}
          <section className="flex flex-col gap-2 rounded-xl bg-fog p-3 md:p-3.5">
            <h3 className="font-display text-[1rem] font-semibold">Traveller details</h3>
            <div className="grid grid-cols-2 gap-2">
              <Input label="Your name" name="name" required autoComplete="name" error={errors.name} />
              <Input label="Phone" name="phone" type="tel" required autoComplete="tel" error={errors.phone} />
              <div className="col-span-2">
                <BookingEmail account={account} error={errors.email} wide={false} />
              </div>
              <Input label="Pickup point (hotel, airport, station…)" name="pickup" required wide error={errors.pickup} />
            </div>
          </section>
        </div>
      </div>

      {/* Pay bar */}
      <div className="border-t border-ink/10 bg-fog px-3 pt-2.5 md:px-5" style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))" }}>
        {failure ? (
          <p role="alert" className="mb-2 rounded-xl border border-alert/30 bg-alert/5 px-4 py-2.5 text-[0.88rem] leading-relaxed">
            {failure}{" "}
            <a href={`tel:${s.phone.replace(/[^0-9+]/g, "")}`} className="font-semibold underline underline-offset-4">
              Call {s.phone}
            </a>
          </p>
        ) : null}
        <ConfirmationLine account={account} />
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <p className="text-[0.8rem] text-moss md:flex-1">
            {mode === "part" ? `Pay ${s.packagePartPercent}% now to confirm; the balance to the driver at pickup.` : "Pay the full fare now, nothing to pay the driver."}
          </p>
          <div role="radiogroup" aria-label="How would you like to pay?" className="grid grid-cols-2 gap-2 md:w-[22rem]">
            {(["part", "full"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className="flex min-w-0 cursor-pointer flex-col items-start rounded-xl border border-ink/15 px-3 py-1.5 text-left md:flex-row md:items-baseline md:justify-between md:gap-2 md:py-2 transition-colors aria-checked:border-ink aria-checked:bg-ink aria-checked:text-fog"
              >
                <span className="text-[0.76rem] whitespace-nowrap">{m === "part" ? `Part pay (${s.packagePartPercent}%)` : "Full pay"}</span>
                <span className="font-mono text-[0.95rem] font-semibold tabular-nums">{formatInr(m === "part" ? picked.part : picked.price)}</span>
              </button>
            ))}
          </div>
          <PayButton busy={busy} disabled={tooMany} className="min-w-36 px-6 py-2.5 max-md:w-full">
            {`Pay ${formatInr(mode === "part" ? picked.part : picked.price)}`}
          </PayButton>
        </div>
      </div>
    </form>
  );
}

function CustomForm({ title, settings: s }: { title: string; settings: CabSettings }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const next = validContact(f);
        setErrors(next);
        if (Object.keys(next).length) return;
        const text = `Hello, I want to customize ${title}. Name: ${f.get("name")}, phone ${f.get("phone")}, ${f.get("travellers") || "?"} travellers. Changes: ${f.get("message") || "-"}`;
        if (s.whatsapp) window.open(waLink(s.whatsapp, text), "_blank", "noopener");
      }}
    >
      <div className={`${DRAWER_BODY} grid grid-cols-2 content-start gap-2 px-3 py-3 md:px-5`}>
        <p className="col-span-2 text-[0.88rem] leading-relaxed text-ink/80">Tell us what you would like to change (places, days, cab or dates) and we will call you with a quote.</p>
        <Input label="Your name" name="name" required autoComplete="name" error={errors.name} />
        <Input label="Phone" name="phone" type="tel" required autoComplete="tel" error={errors.phone} />
        <Input label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
        <Input label="Travellers" name="travellers" type="number" inputMode="numeric" min={1} max={60} />
        <p className="col-span-2 flex flex-col gap-1">
          <label htmlFor="pk-message" className="sr-only">
            What would you like to change?
          </label>
          <textarea id="pk-message" name="message" rows={2} placeholder="What would you like to change?" className={INPUT} />
        </p>
      </div>
      <div className="border-t border-ink/10 p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))" }}>
        <button type="submit" className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-ink px-6 py-3.5 font-display font-semibold text-fog transition-transform hover:-translate-y-px">
          <WhatsAppIcon />
          Send enquiry on WhatsApp
        </button>
      </div>
    </form>
  );
}


/** After a cab's name in the list: " · Sold out", " · Only 2 left", or nothing. */
function stockNote(left: number | undefined): string {
  if (left === undefined) return "";
  if (left === 0) return " · Sold out";
  return left <= FEW_LEFT ? ` · Only ${left} left` : "";
}

/**
 * Free cabs of each type for the package starting on `date` (Cab inventory, 20 Dec 2026), asked
 * from the server whenever the date changes; null until known (then nothing is shown).
 */
function usePackageStock(slug: string, date: string | null): { date: string; cabs: Record<string, number> } | null {
  const [state, setState] = useState<{ date: string; cabs: Record<string, number> } | null>(null);
  useEffect(() => {
    if (!date) return;
    const ask = new AbortController();
    fetch(`/api/taxi-packages/${encodeURIComponent(slug)}/stock/?date=${date}`, { cache: "no-store", signal: ask.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: { cabs?: Record<string, number> } } | null) => {
        if (json?.data?.cabs) setState({ date, cabs: json.data.cabs });
      })
      .catch(() => {}); // no stock shown; the booking itself still checks
    return () => ask.abort();
  }, [slug, date]);
  return state;
}
