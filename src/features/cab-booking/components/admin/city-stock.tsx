"use client";

/**
 * Admin → Cab inventory, one city, in two steps shown one at a time:
 * 1. Number of cabs: filled in for a range of dates, all cabs at once (dates only since 26 Dec 2026,
 *    client decision: no everyday number), over a 14-day table (each cab: free of how many, booked).
 *    Clicking a day lists its bookings and changes that cab on that day.
 * 2. Extra charges: per cab, for trips starting in the city (city-charges.tsx).
 * Saves reload the page's numbers. What is typed in a step stays while the other one is open.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { card, errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { ArrowUpRightIcon, CheckIcon } from "@/ui/icons";
import { MAX_CABS, type CityDayCab, type CityStock, type DatesReply } from "../../cab-inventory.types";
import { FEW_LEFT } from "../../stock-pools";
import { ChargesCard } from "./city-charges";
import { messageOf, put } from "./city-stock-api";
import { shiftIsoDate } from "@/ui/business-date";

const dayName = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const dayNum = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const longDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const short = (name: string) => name.replace(/\s*\/\s*Similar$/i, "");
const okNumber = (s: string) => /^\d{1,3}$/.test(s.trim()) && Number(s) <= MAX_CABS;

const PLURAL = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** `nav`: the date buttons over the table (they reload the page). */
export function CityStockEditor({ data, step: first, nav }: { data: CityStock; step: 1 | 2; nav: React.ReactNode }) {
  const [step, setStep] = useState(first);
  const [unsaved, setUnsaved] = useState<{ 1?: boolean; 2?: boolean }>({});
  const city = data.city!;
  const filled = data.cabs.filter((c) => c.until && c.until >= data.today).length;
  const charged = Object.keys(data.charges?.[city.id] ?? {}).length;
  const steps = [
    { id: 1 as const, title: "Number of cabs", done: filled > 0, text: filled ? `Filled for ${filled} of ${PLURAL(data.cabs.length, "cab")}` : "No dates filled in" },
    { id: 2 as const, title: "Extra charges", done: charged > 0, text: !data.charges ? "No access" : charged ? `Set for ${charged} of ${PLURAL(data.cabs.length, "cab")}` : "Not set" },
  ];

  if (!data.cabs.length) {
    return (
      <p className={`${card} p-5 text-moss`}>
        No cab types yet. Add them in{" "}
        <Link href={`${ADMIN_PATHS.cabFares}vehicles/`} className="text-river underline underline-offset-4">
          Cab fares → Cab types
        </Link>{" "}
        first, then come back to set how many {city.name} has.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label={`Steps for ${city.name}`}>
        <ol className="grid gap-2 sm:grid-cols-2">
          {steps.map((s) => {
            const on = s.id === step;
            const dirty = unsaved[s.id];
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  aria-current={on ? "step" : undefined}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${on ? "border-river bg-river text-cloud" : "border-ink/10 bg-white hover:border-ink/30"}`}
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[0.9rem] font-semibold ${s.done ? "bg-jade text-river-deep" : on ? "bg-white/15" : "bg-fog text-moss"}`}>
                    {s.done ? <CheckIcon title={`Step ${s.id}, filled in`} /> : s.id}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{s.id}. {s.title}</span>
                    <span className={`block text-[0.8rem] ${on ? "text-cloud/75" : "text-moss"}`}>{dirty ? "Not saved yet" : s.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <div hidden={step !== 1}>
        <DatesStep data={data} nav={nav} onDirty={(on) => setUnsaved((u) => ({ ...u, 1: on }))} />
      </div>
      <div hidden={step !== 2}>
        <ChargesCard data={data} onDirty={(on) => setUnsaved((u) => ({ ...u, 2: on }))} />
      </div>
    </div>
  );
}

function DatesStep({ data, nav, onDirty }: { data: CityStock; nav: React.ReactNode; onDirty: (dirty: boolean) => void }) {
  const [pick, setPick] = useState<{ cab: string; date: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const city = data.city!;
  return (
    <div className="flex flex-col gap-6">
      <FillCard data={data} onDirty={onDirty} />

      {nav}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
            {city.name} · {dayNum(data.days[0]!)} – {dayNum(data.days.at(-1)!)}
          </h2>
          <Legend />
        </div>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[60rem] border-collapse text-[0.82rem] tabular-nums">
            <thead>
              <tr className="border-b border-ink/10">
                <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium">
                  Cab
                </th>
                {data.days.map((d) => (
                  <th key={d} scope="col" className={`px-1.5 py-2 text-center font-medium ${d === data.today ? "bg-river/8" : ""}`}>
                    <span className="block text-[0.72rem] font-normal text-moss">{d === data.today ? "Today" : dayName(d)}</span>
                    {dayNum(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.cabs.map((c) => (
                <tr key={c.key} className="border-b border-ink/10 last:border-0">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-normal">
                    <span className="block font-medium">{short(c.name)}</span>
                    <span className="text-[0.75rem] text-moss">
                      {untilText(c.until, data.today)}
                      {c.hidden ? " · hidden" : ""}
                    </span>
                  </th>
                  {c.days.map((day, i) => {
                    const date = data.days[i]!;
                    const on = pick?.cab === c.key && pick.date === date;
                    return (
                      <td key={date} className={`p-1 ${date === data.today ? "bg-river/8" : ""}`}>
                        <Cell
                          day={day}
                          on={on}
                          label={`${short(c.name)} on ${longDate(date)}`}
                          onClick={() => {
                            setPick({ cab: c.key, date });
                            requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[0.8rem] text-moss">
          Every online booking starting anywhere in {city.name} (e.g. {city.name} Airport, a {city.name} hotel) takes one of these cabs. Phone bookings are not counted. Click a day to see its bookings or change it.
        </p>
      </section>

      <div ref={formRef} className="scroll-mt-28">{pick ? <DayCard key={`${pick.cab}|${pick.date}`} data={data} pick={pick} /> : null}</div>
    </div>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.78rem] text-moss">
      <span>free of how many</span>
      <span>– = no cabs</span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-[#f4c58a]" /> {FEW_LEFT} or fewer free
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-ink" /> full
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-alert" /> overbooked
      </span>
    </p>
  );
}

/** One day of one cab: "4 / 6", coloured by how full it is; "–" when there are none that day. */
function Cell({ day, on, label, onClick }: { day: CityDayCab; on: boolean; label: string; onClick: () => void }) {
  const none = day.count === 0 && day.booked === 0;
  const tone =
    day.free < 0
      ? "bg-alert text-white"
      : none
        ? "bg-ink/[0.04] text-moss"
        : day.free === 0
          ? "bg-ink text-cloud"
          : day.free <= FEW_LEFT
            ? "bg-[#fdebd3] text-[#9a4a06]"
            : "bg-fog text-ink";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={`${label}: ${none ? (day.filled ? "none" : "not filled in") : `${day.free} of ${day.count} free, ${day.booked} booked`}`}
      className={`flex w-full cursor-pointer flex-col items-center rounded-lg px-1 py-1.5 leading-tight transition-shadow hover:ring-2 hover:ring-ink/20 ${tone} ${on ? "ring-2 ring-river" : ""}`}
    >
      <span className="font-semibold">
        {none ? "–" : `${day.free} / ${day.count}`}
      </span>
      <span className="text-[0.7rem] opacity-75">{day.booked ? `${day.booked} booked` : none && !day.filled ? "not filled" : "\u00a0"}</span>
    </button>
  );
}

const untilText = (until: string | null, today: string) => (!until ? "never filled" : until < today ? `ended ${dayNum(until)}` : `filled until ${dayNum(until)} ${until.slice(0, 4)}`);

const RANGES = [
  { label: "1 month", days: 30 },
  { label: "6 months", days: 182 },
  { label: "1 year", days: 365 },
] as const;

/**
 * Saves numbers for dates. When some of the dates already have another number the server saves
 * nothing and says which, and the question shows until staff choose (`answer`).
 */
function useSaveDates(city: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<string[]>([]);
  async function save(body: { from: string; to: string; counts: Record<string, number>; existing?: "replace" | "keep" }): Promise<DatesReply | null> {
    if (busy) return null;
    setBusy(true);
    setError(null);
    setAsk([]);
    try {
      const reply = await put<DatesReply>(`${ADMIN_API}/cab-inventory/dates/`, { city, ...body });
      if (reply.ask.length) {
        setAsk(reply.ask);
        return null;
      }
      router.refresh();
      return reply;
    } catch (e) {
      setError(messageOf(e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy, error, ask, setAsk };
}

function AskExisting({ ask, busy, onAnswer, onCancel }: { ask: string[]; busy: boolean; onAnswer: (existing: "replace" | "keep") => void; onCancel: () => void }) {
  if (!ask.length) return null;
  return (
    <div role="alert" className="rounded-xl border border-[#d9a400]/50 bg-[#fff6d6] p-4 text-[0.9rem]">
      <p className="font-semibold">Some of these dates already have another number</p>
      <ul className="mt-1 text-moss">
        {ask.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => onAnswer("keep")} className={primaryButton}>
          Keep those, fill the rest
        </button>
        <button type="button" disabled={busy} onClick={() => onAnswer("replace")} className={secondaryButton}>
          Replace them
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="cursor-pointer px-3 text-river underline-offset-4 hover:underline">
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Fills all cabs in for a range of dates. An empty box leaves that cab as it is. */
function FillCard({ data, onDirty }: { data: CityStock; onDirty: (dirty: boolean) => void }) {
  const city = data.city!;
  // Start after the first filled dates to end, so filling again carries on from there.
  const ends = data.cabs.flatMap((c) => (c.until && c.until >= data.today ? [c.until] : []));
  const start = ends.length === data.cabs.length ? shiftIsoDate(ends.toSorted()[0]!, { days: 1 }) : data.today;
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(shiftIsoDate(start, { days: 364 }));
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const { save, busy, error, ask, setAsk } = useSaveDates(city.id);
  const typed = data.cabs.filter((c) => (draft[c.key] ?? "").trim() !== "");
  const bad = typed.filter((c) => !okNumber(draft[c.key]!));
  const datesOk = !!from && !!to && to >= from && from >= data.today;

  const change = (next: Record<string, string>) => {
    setDraft(next);
    setAsk([]);
    setDone(null);
    onDirty(Object.values(next).some((v) => v.trim() !== ""));
  };
  const dates = (a: string, b: string) => {
    setFrom(a);
    setTo(b);
    setAsk([]);
    setDone(null);
  };

  async function submit(existing?: "replace" | "keep") {
    if (!datesOk || !typed.length || bad.length) return;
    setDone(null);
    const reply = await save({ from, to, counts: Object.fromEntries(typed.map((c) => [c.key, Number(draft[c.key])])), ...(existing ? { existing } : {}) });
    if (!reply) return;
    if (!reply.saved) return setDone("Nothing changed: these dates already had numbers.");
    const what = typed.map((c) => `${short(c.name)} ${Number(draft[c.key])}`).join(", ");
    change({});
    setDone(`Saved: ${what}, ${from === to ? longDate(from) : `${longDate(from)} – ${longDate(to)}`}${existing === "keep" ? " (dates that already had a number were kept)" : ""}.`);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={`${card} flex flex-col gap-4 p-5`}
    >
      <div>
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">Fill cabs in {city.name}</h2>
        <p className="text-[0.88rem] text-moss">Choose the dates, then how many of each cab there are on every one of them. Dates that aren&apos;t filled in have no cabs: customers can only send a query.</p>
      </div>
      {data.canEdit ? (
        <>
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
            <legend className="sr-only">Dates</legend>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              From
              <input type="date" value={from} min={data.today} onChange={(e) => dates(e.target.value, to)} className={`${inputClass(!!from && from < data.today)} h-11! w-auto! px-3!`} />
            </label>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              To
              <input type="date" value={to} min={from || data.today} onChange={(e) => dates(from, e.target.value)} className={`${inputClass(!!to && to < from)} h-11! w-auto! px-3!`} />
            </label>
            <span className="flex flex-wrap gap-2">
              {RANGES.map((r) => (
                <button key={r.label} type="button" disabled={!from} onClick={() => dates(from, shiftIsoDate(from, { days: r.days - 1 }))} className={`${secondaryButton} h-11! px-4! text-[0.88rem]`}>
                  {r.label}
                </button>
              ))}
            </span>
          </fieldset>
          {!datesOk && from && to ? <p className="text-[0.85rem] text-alert">{from < data.today ? "Dates before today can't be changed." : "The last date can't be before the first."}</p> : null}
        </>
      ) : null}
      <fieldset disabled={!data.canEdit || busy} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Cabs</legend>
        {data.cabs.map((c) => (
          <label key={c.key} className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
            <span className="text-[0.92rem]">
              {c.name}
              {c.hidden ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] text-moss">Hidden</span> : null}
              <span className={`block text-[0.78rem] ${c.until && c.until < data.today ? "text-alert" : "text-moss"}`}>{untilText(c.until, data.today)}</span>
            </span>
            {data.canEdit ? (
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_CABS}
                value={draft[c.key] ?? ""}
                onChange={(e) => change({ ...draft, [c.key]: e.target.value })}
                aria-label={`Number of ${c.name}`}
                aria-invalid={bad.includes(c) || undefined}
                className={`${inputClass(bad.includes(c))} h-10! w-20! px-2! text-right`}
              />
            ) : null}
          </label>
        ))}
      </fieldset>
      <AskExisting ask={ask} busy={busy} onAnswer={(a) => void submit(a)} onCancel={() => setAsk([])} />
      {error ? <p className={errorBox}>{error}</p> : null}
      {done ? <p role="status" className={successBox}>{done}</p> : null}
      {data.canEdit ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={busy || !datesOk || !typed.length || bad.length > 0} className={primaryButton}>
            {busy ? <span className={spinner} aria-hidden="true" /> : null}
            Fill these dates
          </button>
          <span className="text-[0.85rem] text-moss">An empty box leaves that cab as it is. 0 = none on those dates.</span>
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">You can look, but changing numbers needs “Cab inventory” edit access.</p>
      )}
    </form>
  );
}

/** One cab on the day clicked: its bookings, and its number that day. */
function DayCard({ data, pick }: { data: CityStock; pick: { cab: string; date: string } }) {
  const row = data.cabs.find((c) => c.key === pick.cab);
  const shownDay = row?.days[data.days.indexOf(pick.date)];
  const [count, setCount] = useState(String(shownDay?.count ?? 0));
  const [done, setDone] = useState(false);
  const { save, busy, error } = useSaveDates(data.city!.id);
  const past = pick.date < data.today;
  if (!row || !shownDay) return null;

  const dayBookings = data.bookings ? data.bookings.filter((b) => b.cab === pick.cab && b.date === pick.date) : null;

  return (
    <section className={`${card} flex flex-col gap-4 p-5`}>
      <div>
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
          {short(row.name)} · {longDate(pick.date)}
        </h2>
        <p className="text-[0.9rem] text-moss">
          {shownDay.filled ? `${shownDay.count} cab${shownDay.count === 1 ? "" : "s"}` : "Not filled in, so no cabs"} · {shownDay.booked} booked
          {shownDay.waiting ? ` (${shownDay.waiting} waiting for payment)` : ""} ·{" "}
          {shownDay.free < 0 ? <strong className="text-alert">overbooked by {-shownDay.free}</strong> : `${shownDay.free} free`}
        </p>
      </div>

      {dayBookings ? (
        dayBookings.length ? (
          <ul className="flex flex-col divide-y divide-ink/10 rounded-xl border border-ink/10 bg-fog/40 text-[0.88rem]">
            {dayBookings.map((b, i) => (
              <li key={`${b.ref}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} className="flex items-center gap-1 font-mono font-semibold text-river hover:underline">
                  {b.ref}
                  <ArrowUpRightIcon className="text-[0.8em]" />
                </Link>
                <span>{b.name}</span>
                <span className="text-moss">{b.trip}</span>
                <span className="text-moss">
                  pickup {b.pickupDate} {b.pickupTime}
                </span>
                {b.waiting ? <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">waiting for payment</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.88rem] text-moss">No bookings use this cab on this day.</p>
        )
      ) : shownDay.booked ? (
        <p className="text-[0.85rem] text-moss">Who booked is shown only to staff with “Cab enquiries &amp; bookings” access.</p>
      ) : null}

      {past ? (
        <p className="text-[0.85rem] text-moss">Days before today can&apos;t be changed.</p>
      ) : data.canEdit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!okNumber(count)) return;
            setDone(null !== (await save({ from: pick.date, to: pick.date, counts: { [pick.cab]: Number(count) }, existing: "replace" })));
          }}
          className="flex flex-col gap-3"
        >
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
            <legend className="sr-only">Change this day</legend>
            <label className="flex flex-col gap-1 text-[0.85rem]">
              Cabs on this day
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_CABS}
                value={count}
                onChange={(e) => {
                  setCount(e.target.value);
                  setDone(false);
                }}
                className={`${inputClass(!okNumber(count))} h-11! w-24! px-3! text-right`}
              />
            </label>
            <button type="submit" disabled={busy || !okNumber(count)} className={primaryButton}>
              {busy ? <span className={spinner} aria-hidden="true" /> : null}
              Save this day
            </button>
          </fieldset>
          <p className="text-[0.82rem] text-moss">For several days, use the form at the top.</p>
          {error ? <p className={errorBox}>{error}</p> : null}
          {done ? <p role="status" className={successBox}>Saved.</p> : null}
        </form>
      ) : null}
    </section>
  );
}
