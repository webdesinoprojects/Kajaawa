"use client";

/**
 * Admin → Cab inventory, step 2 of a city (client request, 25 Dec 2026): what each cab costs beyond
 * its fare on trips starting there. "Copy from another city" fills the boxes with that city's
 * amounts; nothing is saved until Save.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API } from "@/config/admin";
import { card, errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import { CHARGE_KEYS, MAX_CHARGE, NO_CHARGES, type ChargeKey, type Charges, type CityStock } from "../../cab-inventory.types";
import { messageOf, put } from "./city-stock-api";

const COLUMNS: Record<ChargeKey, { label: string; hint: string }> = {
  extraKm: { label: "Extra km", hint: "each km after those included" },
  extraHour: { label: "Extra hour", hint: "hourly packages" },
  waiting: { label: "Waiting", hint: "per hour" },
  perExtraDay: { label: "Extra day", hint: "round trips" },
};

type Draft = Record<string, Record<ChargeKey, string>>;
/** 0 shows as an empty box: no charge. */
const toText = (c: Charges = NO_CHARGES) => Object.fromEntries(CHARGE_KEYS.map((k) => [k, c[k] ? String(c[k]) : ""])) as Record<ChargeKey, string>;
const ok = (s: string) => s.trim() === "" || (/^\d{1,6}$/.test(s.trim()) && Number(s) <= MAX_CHARGE);
const toCharges = (d: Record<ChargeKey, string>) => Object.fromEntries(CHARGE_KEYS.map((k) => [k, Number(d[k].trim() || 0)])) as Charges;

export function ChargesCard({ data, onDirty }: { data: CityStock; onDirty: (dirty: boolean) => void }) {
  const router = useRouter();
  const city = data.city!;
  const saved = data.charges?.[city.id] ?? {};
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(data.cabs.map((c) => [c.key, toText(saved[c.key])])));
  const [copying, setCopying] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!data.charges) return <p className={`${card} p-5 text-moss`}>Extra charges are prices: seeing them needs “Cab fares &amp; packages” access.</p>;

  const isChanged = (d: Draft) => data.cabs.some((c) => CHARGE_KEYS.some((k) => !ok(d[c.key]![k]) || toCharges(d[c.key]!)[k] !== (saved[c.key] ?? NO_CHARGES)[k]));
  const change = (next: Draft) => {
    setDraft(next);
    setNote(null);
    setError(null);
    onDirty(isChanged(next));
  };
  const bad = data.cabs.some((c) => CHARGE_KEYS.some((k) => !ok(draft[c.key]![k])));
  const changed = isChanged(draft);
  const others = data.cities.filter((c) => c.id !== city.id && data.charges![c.id]);
  const shown = others.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()));

  function copy(id: string, name: string) {
    const from = data.charges![id] ?? {};
    change(Object.fromEntries(data.cabs.map((c) => [c.key, toText(from[c.key])])));
    setCopying(false);
    setSearch("");
    setNote(`${name}'s charges are filled in below. Change what differs, then save.`);
  }

  async function save() {
    if (busy || bad || !changed) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await put(`${ADMIN_API}/cab-inventory/charges/`, {
        city: city.id,
        charges: Object.fromEntries(data.cabs.map((c) => [c.key, toCharges(draft[c.key]!)])),
        before: Object.fromEntries(data.cabs.map((c) => [c.key, saved[c.key] ?? NO_CHARGES])),
      });
      onDirty(false);
      setNote("Saved. The website uses these charges now.");
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className={`${card} flex flex-col gap-4 p-5`}
    >
      <div>
        <h2 className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">Extra charges in {city.name}</h2>
        <p className="text-[0.88rem] text-moss">
          In rupees, for every trip that starts in {city.name}. Empty = no charge, and customers don&apos;t see it. Extra day is added to the online price of longer round trips; the others are shown to the customer and paid to the driver.
        </p>
      </div>
      <fieldset disabled={!data.canEditCharges || busy} className="overflow-x-auto">
        <legend className="sr-only">Extra charges of each cab</legend>
        <table className="w-full min-w-[38rem] border-collapse text-[0.92rem]">
          <thead>
            <tr className="border-b border-ink/10 text-left">
              <th scope="col" className="py-2 pr-3 font-medium">Cab</th>
              {CHARGE_KEYS.map((k) => (
                <th key={k} scope="col" className="px-1.5 py-2 font-medium">
                  {COLUMNS[k].label}
                  <span className="block text-[0.75rem] font-normal text-moss">{COLUMNS[k].hint}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.cabs.map((c) => (
              <tr key={c.key} className="border-b border-ink/10 last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-normal">
                  {c.name}
                  {c.hidden ? <span className="ml-2 rounded-md bg-fog px-1.5 py-0.5 text-[0.72rem] text-moss">Hidden</span> : null}
                </th>
                {CHARGE_KEYS.map((k) => {
                  const wrong = !ok(draft[c.key]![k]);
                  return (
                    <td key={k} className="px-1.5 py-2">
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="text-moss">₹</span>
                        <input
                          inputMode="numeric"
                          value={draft[c.key]![k]}
                          placeholder="none"
                          aria-label={`${c.name}: ${COLUMNS[k].label}, rupees`}
                          aria-invalid={wrong || undefined}
                          onChange={(e) => change({ ...draft, [c.key]: { ...draft[c.key]!, [k]: e.target.value } })}
                          className={`${inputClass(wrong)} h-10! w-24! px-2! text-right`}
                        />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>

      {copying ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink/10 bg-fog/40 p-4">
          <label className="flex flex-col gap-1 text-[0.88rem] font-medium">
            Copy charges from
            <input type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search cities" className={`${inputClass()} h-10! max-w-xs px-3!`} />
          </label>
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {shown.map((c) => (
              <button key={c.id} type="button" onClick={() => copy(c.id, c.name)} className="cursor-pointer rounded-full border border-ink/15 bg-white px-3.5 py-1.5 text-[0.9rem] hover:border-ink/35">
                {c.name}
              </button>
            ))}
            {shown.length ? null : <p className="text-[0.88rem] text-moss">No city with charges matches.</p>}
          </div>
        </div>
      ) : null}

      {bad ? <p className="text-[0.85rem] text-alert">Whole rupees only, at most {MAX_CHARGE.toLocaleString("en-IN")}.</p> : null}
      {error ? <p className={errorBox}>{error}</p> : null}
      {note ? <p className={successBox}>{note}</p> : null}
      {data.canEditCharges ? (
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !changed || bad} className={primaryButton}>
            {busy ? <span className={spinner} aria-hidden="true" /> : null}
            Save extra charges
          </button>
          {others.length ? (
            <button type="button" onClick={() => setCopying(!copying)} aria-expanded={copying} className={secondaryButton}>
              {copying ? "Cancel copying" : "Copy from another city"}
            </button>
          ) : null}
        </div>
      ) : (
        <p className="text-[0.85rem] text-moss">You can look, but changing charges needs “Cab fares &amp; packages” edit access.</p>
      )}
    </form>
  );
}
