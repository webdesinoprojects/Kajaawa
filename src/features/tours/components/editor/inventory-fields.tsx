"use client";

/**
 * The tour editor's Inventory tab (client request, 29 Dec 2026): what the tour can run out of
 * (saved with the tour), and its dates (InventoryDates: saved at once, on their own).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import type { UnifiedTour } from "@/content/tours/unified-schema";
import { List, NumberField, Text, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { messageOf, put } from "@/features/cab-booking/components/admin/city-stock-api";
import { shiftIsoDate } from "@/ui/business-date";
import { FEW_STOCK, MAX_STOCK, stockNights, type StockDay, type StockItem, type TourStockView } from "../../inventory";

const newItem = (): StockItem => ({ id: `item-${crypto.randomUUID().slice(0, 8)}`, name: "", count: 1, sleeps: 2 });

export function InventoryItems() {
  const { data } = useEditor();
  const tour = data as UnifiedTour;
  return (
    <List
      path={["inventory"]}
      label="Items"
      hint="With no items, nothing is limited."
      make={newItem}
      max={20}
      addLabel="Add item"
      title={(i: StockItem) => (i.name ? `${i.name} · ${Number.isFinite(i.count) ? i.count : "?"}` : "New item")}
    >
      {(p, item: StockItem) => (
        <>
          <Text path={[...p, "name"]} label="Item" wide maxLength={60} placeholder="Camping tent" hint="Customers see this name when it is nearly or fully booked." />
          <NumberField path={[...p, "count"]} label="How many you have" min={0} hint="Every day. A date can have another number: see Dates below." />
          <NumberField path={[...p, "sleeps"]} label="People in one" min={1} hint="Kids count too. With 2, a group of 5 takes 3." />
          <NumberField
            path={[...p, "nights"]}
            label="Nights one booking keeps it"
            optional
            min={1}
            hint={`Empty: the trip's nights (${stockNights({}, tour.duration)} for this tour's Duration text). With 1 night, new guests can have it the next day.`}
          />
          <UsedBy item={item} />
        </>
      )}
    </List>
  );
}

/** Which packages use the item. A package uses one item, so ticking it here takes it off another. */
function UsedBy({ item }: { item: StockItem }) {
  const { data, set, disabled } = useEditor();
  const tour = data as UnifiedTour;
  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <legend className="mb-1.5 text-[0.9rem] font-medium">Packages that use it</legend>
      {tour.packages.map((pkg, i) => {
        const other = pkg.stockItem && pkg.stockItem !== item.id ? tour.inventory?.find((x) => x.id === pkg.stockItem) : undefined;
        const path: Path = ["packages", i, "stockItem"];
        return (
          <label key={pkg.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-white px-3.5 py-2.5 has-[:disabled]:cursor-not-allowed">
            <input type="checkbox" checked={pkg.stockItem === item.id} onChange={(e) => set(path, e.target.checked ? item.id : undefined)} className="mt-1 size-4 shrink-0 accent-river" />
            <span className="min-w-0">
              <span className="block text-[0.95rem]">{pkg.name || `Package ${i + 1}`}</span>
              {other ? <span className="block text-[0.82rem] text-moss">Now uses {other.name || "another item"}. Ticking it here changes that.</span> : null}
            </span>
          </label>
        );
      })}
      <p className="text-[0.82rem] text-moss">Packages ticked on the same item share its number. A package not ticked anywhere has no limit.</p>
    </fieldset>
  );
}

const day = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const shortDay = (iso: string) => day(iso, { day: "numeric", month: "short" });
const longDay = (iso: string) => day(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const okNumber = (s: string) => /^\d{1,3}$/.test(s.trim()) && Number(s) <= MAX_STOCK;

/** `tourId` null: the tour is being added. `version` changes with each save of the tour, which may change the items. */
export function InventoryDates({ tourId, version, canEdit }: { tourId: string | null; version: string; canEdit: boolean }) {
  const [view, setView] = useState<TourStockView | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [pick, setPick] = useState<{ item: string; date: string } | null>(null);
  const url = `${ADMIN_API}/tours/${tourId}/stock/`;

  useEffect(() => {
    if (!tourId) return;
    const stop = new AbortController();
    fetch(`${url}${from ? `?from=${from}` : ""}`, { signal: stop.signal })
      .then((r) => r.json())
      .then((reply: { ok: boolean; data?: TourStockView }) => {
        if (!reply.ok || !reply.data) throw new Error("refused");
        setView(reply.data);
        setFailed(false);
      })
      .catch(() => {
        if (!stop.signal.aborted) setFailed(true);
      });
    return () => stop.abort();
  }, [tourId, url, from, version, reload]);

  if (!tourId) return <p className="text-[0.95rem] sm:col-span-2">Add the tour first; then its dates show here.</p>;
  if (failed)
    return (
      <div className={`${errorBox} flex flex-wrap items-center justify-between gap-3 sm:col-span-2`}>
        <span>The dates couldn&apos;t be loaded.</span>
        <button type="button" onClick={() => setReload((n) => n + 1)} className={secondaryButton}>
          Try again
        </button>
      </div>
    );
  if (!view) return <p className="text-moss sm:col-span-2">Loading the dates…</p>;
  if (!view.items.length) return <p className="text-[0.95rem] sm:col-span-2">Add an item above and save the tour; then its dates show here.</p>;

  const picked = pick && view.items.find((i) => i.id === pick.item);
  const pickedDay = picked?.days.find((d) => d.date === pick?.date);
  return (
    <div className="flex min-w-0 flex-col gap-5 sm:col-span-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex flex-col gap-1 text-[0.85rem]">
          Show from
          <input type="date" value={view.from} onChange={(e) => e.target.value && setFrom(e.target.value)} className={`${inputClass(false)} h-11! w-auto! px-3!`} />
        </label>
        <span className="flex gap-2">
          <button type="button" onClick={() => setFrom(shiftIsoDate(view.from, { days: -14 }))} className={`${secondaryButton} h-11! px-4!`}>
            Earlier
          </button>
          <button type="button" onClick={() => setFrom(shiftIsoDate(view.from, { days: 14 }))} className={`${secondaryButton} h-11! px-4!`}>
            Later
          </button>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
        <table className="w-full min-w-[56rem] border-collapse text-[0.82rem] tabular-nums">
          <caption className="sr-only">Free of how many, by date</caption>
          <thead>
            <tr className="border-b border-ink/10">
              <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium">
                Item
              </th>
              {view.dates.map((d) => (
                <th key={d} scope="col" className="px-1 py-2 text-center font-medium">
                  <span className="block text-[0.72rem] font-normal text-moss">{d === view.today ? "Today" : day(d, { weekday: "short" })}</span>
                  {shortDay(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.items.map((item) => (
              <tr key={item.id} className="border-b border-ink/10 last:border-0">
                <th scope="row" className="sticky left-0 z-10 max-w-40 bg-white px-3 py-2 text-left font-medium">
                  {item.name}
                </th>
                {item.days.map((d) => (
                  <td key={d.date} className="p-1">
                    <DayCell d={d} label={`${item.name} on ${longDay(d.date)}`} on={pick?.item === item.id && pick.date === d.date} onClick={() => setPick({ item: item.id, date: d.date })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.82rem] text-moss">Each box: free of how many that night. Click one to see who booked, change its number, or add bookings taken by phone or WhatsApp.</p>

      {picked && pickedDay ? (
        <DayPanel
          key={`${picked.id}|${pickedDay.date}`}
          item={picked}
          d={pickedDay}
          past={pickedDay.date < view.today}
          canEdit={canEdit}
          url={url}
          bookings={view.bookings?.filter((b) => b.itemId === picked.id && b.date === pickedDay.date) ?? null}
          onSaved={() => setReload((n) => n + 1)}
        />
      ) : null}
    </div>
  );
}

function DayCell({ d, label, on, onClick }: { d: StockDay; label: string; on: boolean; onClick: () => void }) {
  const tone = d.free < 0 ? "bg-alert text-white" : d.free === 0 ? "bg-ink text-cloud" : d.free <= FEW_STOCK && d.free < d.total ? "bg-[#fdebd3] text-[#9a4a06]" : "bg-fog text-ink";
  const taken = d.booked + d.offline;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}: ${d.free < 0 ? `overbooked by ${-d.free}` : `${d.free} of ${d.total} free`}, ${taken} booked`}
      onClick={onClick}
      className={`flex w-full cursor-pointer flex-col items-center rounded-lg px-1 py-1.5 leading-tight transition-shadow hover:ring-2 hover:ring-ink/20 ${tone} ${on ? "ring-2 ring-river" : ""}`}
    >
      <span className="font-semibold">
        {d.free} / {d.total}
      </span>
      <span className="text-[0.7rem] whitespace-nowrap opacity-75">{taken ? `${taken} booked` : "\u00a0"}</span>
    </button>
  );
}

/** One item on the day clicked: who booked, and its two numbers, for that day or up to a later one. */
function DayPanel({
  item,
  d,
  past,
  canEdit,
  url,
  bookings,
  onSaved,
}: {
  item: { id: string; name: string; count: number };
  d: StockDay;
  past: boolean;
  canEdit: boolean;
  url: string;
  bookings: TourStockView["bookings"];
  onSaved: () => void;
}) {
  const [to, setTo] = useState(d.date);
  const [count, setCount] = useState(String(d.total));
  const [offline, setOffline] = useState(String(d.offline));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const range = to > d.date;
  // Over several days only what was typed is changed, so a box left alone can't undo other dates' numbers.
  const countChanged = count.trim() !== String(d.total);
  const offlineChanged = offline.trim() !== String(d.offline);
  const bad = !okNumber(count) || !okNumber(offline) || !to || to < d.date;

  async function save(body: { count?: number | null; offline?: number }) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      await put(url, { item: item.id, from: d.date, to, ...body });
      setNote({ ok: true, text: `Saved for ${range ? `${longDay(d.date)} – ${longDay(to)}` : longDay(d.date)}.` });
      if (body.count === null) setCount(String(item.count));
      onSaved();
    } catch (e) {
      setNote({ ok: false, text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  const box = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex flex-col gap-1 text-[0.85rem]">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_STOCK}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setNote(null);
        }}
        aria-invalid={!okNumber(value) || undefined}
        className={`${inputClass(!okNumber(value))} h-11! w-32! px-3! text-right`}
      />
    </label>
  );

  return (
    <section aria-label={`${item.name}, ${longDay(d.date)}`} className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-fog/40 p-4 sm:p-5">
      <div>
        <h3 className="font-display text-[1.1rem] font-semibold">
          {item.name} · {longDay(d.date)}
        </h3>
        <p className="text-[0.9rem] text-moss">
          {d.total} in total · {d.booked} booked online{d.waiting ? ` (${d.waiting} waiting for payment)` : ""} · {d.offline} booked outside the website ·{" "}
          {d.free < 0 ? <strong className="text-alert">overbooked by {-d.free}</strong> : `${d.free} free`}
        </p>
      </div>

      {bookings?.length ? (
        <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white text-[0.88rem]">
          {bookings.map((b) => (
            <li key={b.ref} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
              <Link href={`${ADMIN_PATHS.bookings}${b.ref}/`} target="_blank" className="font-mono font-semibold text-river hover:underline">
                {b.ref}
              </Link>
              <span>{b.name}</span>
              <span className="text-moss">
                takes {b.qty}
                {b.people ? ` for ${b.people} ${b.people === 1 ? "person" : "people"}` : ""}
              </span>
              {b.waiting ? <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[0.75rem] font-semibold text-[#9a4a06]">waiting for payment</span> : null}
            </li>
          ))}
        </ul>
      ) : bookings === null && d.booked ? (
        <p className="text-[0.85rem] text-moss">Who booked is shown only to staff with “Cab enquiries &amp; bookings” access.</p>
      ) : null}

      {past ? (
        <p className="text-[0.85rem] text-moss">Days before today can&apos;t be changed.</p>
      ) : canEdit ? (
        <>
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
            <legend className="sr-only">Change these dates</legend>
            {box("How many there are", count, setCount)}
            {box("Booked outside", offline, setOffline)}
            <label className="flex flex-col gap-1 text-[0.85rem]">
              Until (same day, or later)
              <input type="date" value={to} min={d.date} onChange={(e) => setTo(e.target.value)} className={`${inputClass(!to || to < d.date)} h-11! w-auto! px-3!`} />
            </label>
            <button
              type="button"
              disabled={bad || (!countChanged && !offlineChanged)}
              onClick={() => void save({ ...(countChanged ? { count: Number(count) } : {}), ...(offlineChanged ? { offline: Number(offline) } : {}) })}
              className={primaryButton}
            >
              {busy ? <span className={spinner} aria-hidden="true" /> : null}
              {range ? "Save these dates" : "Save this day"}
            </button>
          </fieldset>
          <p className="text-[0.82rem] text-moss">
            0 in “How many there are” closes the date. Only the box you change is saved, at once: no need to save the tour.
            {d.own !== null ? (
              <>
                {" "}
                <button type="button" disabled={busy} onClick={() => void save({ count: null })} className="cursor-pointer font-medium text-river underline underline-offset-4">
                  Back to the everyday {item.count}
                </button>
              </>
            ) : null}
          </p>
        </>
      ) : null}
      <div role="status" className="empty:hidden">
        {note ? <p className={note.ok ? successBox : errorBox}>{note.text}</p> : null}
      </div>
    </section>
  );
}
