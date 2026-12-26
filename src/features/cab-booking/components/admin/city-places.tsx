"use client";

/**
 * Admin → Cab inventory: the locations of the city shown (client request, 26 Dec 2026), e.g.
 * Shillong Airport. Fares, taxi packages and pages pick them by name; renaming one here changes it
 * in all of them. They have no cabs of their own: trips from them use the city's.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_API } from "@/config/admin";
import { ConfirmProvider, useConfirm } from "@/features/admin-shell/components/confirm-dialog";
import { card, errorBox, inputClass, primaryButton, secondaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { InventoryCity, InventoryPlace } from "../../cab-inventory.types";
import { useSend } from "./use-send";

const API = `${ADMIN_API}/cab-inventory/places/`;
const textButton = "cursor-pointer rounded px-1.5 py-1 text-[0.85rem] underline-offset-4 hover:underline disabled:cursor-not-allowed";

type Props = { city: InventoryCity; places: InventoryPlace[]; canEdit: boolean };

export function CityPlaces(props: Props) {
  return (
    <ConfirmProvider>
      <Places {...props} />
    </ConfirmProvider>
  );
}

function Places({ city, places, canEdit }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const { send, busy, error, setError } = useSend();
  /** The location being changed, "new", or none. */
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [airport, setAirport] = useState(false);
  const [done, setDone] = useState("");

  const start = (place: InventoryPlace | null) => {
    setOpen(place?.id ?? "new");
    setName(place?.name ?? "");
    setAirport(place?.airport ?? false);
    setError("");
    setDone("");
  };

  async function save() {
    if (!name.trim()) return setError("Type the location's name.");
    const old = places.find((p) => p.id === open);
    const reply = old
      ? await send<{ touched: string }>(`${API}${old.id}/`, "PATCH", { name, airport })
      : await send<{ touched: string }>(API, "POST", { city: city.id, name, airport });
    if (!reply) return;
    setOpen(null);
    setDone(old ? (reply.data?.touched ? `Saved. The new name is also in ${reply.data.touched}.` : "Saved.") : `${name.trim()} added. It can be picked in fares and pages now.`);
    router.refresh();
  }

  async function remove(place: InventoryPlace) {
    setDone("");
    if (!(await confirm({ title: `Remove ${place.name}?`, text: "It can no longer be picked in fares and pages.", confirmLabel: "Remove", danger: true }))) return;
    if (!(await send(`${API}${place.id}/`, "DELETE"))) return;
    setDone(`${place.name} removed.`);
    router.refresh();
  }

  const editing = places.find((p) => p.id === open);
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-3 py-3"
    >
      <label htmlFor="place-name" className="text-[0.9rem] font-medium">
        {editing ? `Name of ${editing.name}` : `New location in ${city.name}`}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="place-name" autoFocus value={name} maxLength={100} disabled={busy} onChange={(e) => setName(e.target.value)} placeholder={`${city.name} Airport`} className={`${inputClass(Boolean(error))} h-11! w-72! px-3!`} />
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? <span className={spinner} aria-hidden="true" /> : null}
          {editing ? "Save" : "Add location"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(null);
            setError("");
          }}
          className={secondaryButton}
        >
          Cancel
        </button>
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[0.92rem]">
        <input type="checkbox" checked={airport} disabled={busy} onChange={(e) => setAirport(e.target.checked)} className="size-4 accent-river" />
        This is an airport
      </label>
      {editing?.uses ? <p className="text-[0.82rem] text-moss">A new name goes into everything that uses this location. Text typed in articles stays as it is.</p> : null}
    </form>
  );

  return (
    <section aria-labelledby="places-title" className={`${card} mb-5 flex flex-col gap-3 p-5`}>
      <div>
        <h2 id="places-title" className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">
          Locations in {city.name}
        </h2>
        <p className="mt-1 text-[0.9rem] text-moss">
          Places cabs go to or from, like the airport or a railway station. Cab fares and pages pick them from here. They all use {city.name}&apos;s cabs. “{city.name}” itself can always be picked.
        </p>
      </div>
      {places.length ? (
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {places.map((p) =>
            open === p.id ? (
              <li key={p.id}>{form}</li>
            ) : (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="font-medium">{p.name}</span>
                {p.airport ? <span className="rounded-md bg-river/8 px-2 py-0.5 text-[0.78rem] text-river">Airport</span> : null}
                <span className="text-[0.84rem] text-moss">{p.uses ? `Used by ${p.uses} ${p.uses === 1 ? "fare or page" : "fares and pages"}` : "Not used yet"}</span>
                {canEdit ? (
                  <span className="ml-auto flex gap-1">
                    <button type="button" disabled={busy} onClick={() => start(p)} aria-label={`Edit ${p.name}`} className={`${textButton} text-river`}>
                      Edit
                    </button>
                    <button type="button" disabled={busy} onClick={() => void remove(p)} aria-label={`Remove ${p.name}`} className={`${textButton} text-alert`}>
                      Remove
                    </button>
                  </span>
                ) : null}
              </li>
            ),
          )}
        </ul>
      ) : null}
      {canEdit ? (
        open === "new" ? (
          form
        ) : (
          <button type="button" onClick={() => start(null)} className={`${secondaryButton} self-start`}>
            Add location
          </button>
        )
      ) : null}
      <div role="status" aria-live="polite" className="empty:hidden">
        {error ? <p className={errorBox}>{error}</p> : done ? <p className={successBox}>{done}</p> : null}
      </div>
    </section>
  );
}
