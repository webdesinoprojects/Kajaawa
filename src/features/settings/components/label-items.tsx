"use client";

/**
 * On each label of Admin → Labels: which tours and experiences carry it, and a popup to
 * tick many of them at once (instead of opening each one's editor). Saving the popup
 * saves straight away, apart from the labels list's own Save button; a label made just
 * now has no id until the list is saved, so it asks for that first.
 *
 * The popup has no <form> of its own: React passes events from a popup up to the editor
 * around it, so a submit here would save the labels list.
 */
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { getAt, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { errorBox, inputClass, labelClass, primaryButton, secondaryButton, spinner } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { CrossIcon } from "@/ui/icons";
import type { LabelItem } from "../label-items.types";

const keyOf = (i: { kind: string; slug: string }) => `${i.kind}:${i.slug}`;
const KIND_LABEL = { tour: "Tour", experience: "Experience" } as const;
type Filter = "all" | "tour" | "experience" | "chosen";

export function LabelItems({ path, items, onChanged }: { path: Path; items: LabelItem[]; onChanged: (changed: LabelItem[]) => void }) {
  const { data } = useEditor();
  const id = getAt(data, [...path, "id"]) as string | undefined;
  const name = ((getAt(data, [...path, "name"]) as string | undefined) ?? "").trim() || "this label";
  const [open, setOpen] = useState(false);

  if (!id) {
    return (
      <p className="rounded-xl border border-ink/10 bg-fog/40 px-4 py-3 text-[0.88rem] text-moss sm:col-span-2">
        Save the labels first (the Save button), then come back here to choose which tours and experiences get this label.
      </p>
    );
  }

  const carrying = items.filter((i) => i.labels.includes(id));
  const shown = carrying.slice(0, 6);
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      <p className={labelClass}>Tours and experiences with this label</p>
      {carrying.length ? (
        <p className="text-[0.9rem] text-moss">
          <span className="font-medium text-ink">{carrying.length}</span>: {shown.map((i) => i.title).join(", ")}
          {carrying.length > shown.length ? ` and ${carrying.length - shown.length} more` : ""}
        </p>
      ) : (
        <p className="text-[0.9rem] text-moss">None yet.</p>
      )}
      <div>
        <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} h-10 px-4 text-[0.9rem]`}>
          Choose tours &amp; experiences
        </button>
      </div>
      {open ? <Picker labelId={id} labelName={name} items={items} onClose={() => setOpen(false)} onChanged={onChanged} /> : null}
    </div>
  );
}

function Picker({ labelId, labelName, items, onClose, onChanged }: { labelId: string; labelName: string; items: LabelItem[]; onClose: () => void; onChanged: (changed: LabelItem[]) => void }) {
  const [initial] = useState(() => new Set(items.filter((i) => i.labels.includes(labelId)).map(keyOf)));
  const [chosen, setChosen] = useState(() => new Set(initial));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const needle = q.trim().toLowerCase();
  const visible = items.filter((i) => {
    if (filter === "tour" || filter === "experience") if (i.kind !== filter) return false;
    if (filter === "chosen" && !chosen.has(keyOf(i))) return false;
    return !needle || i.title.toLowerCase().includes(needle) || i.slug.includes(needle);
  });
  const add = items.filter((i) => chosen.has(keyOf(i)) && !initial.has(keyOf(i)));
  const remove = items.filter((i) => !chosen.has(keyOf(i)) && initial.has(keyOf(i)));
  const changes = add.length + remove.length;

  function toggle(item: LabelItem) {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(keyOf(item))) next.add(keyOf(item));
      return next;
    });
    setError("");
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const pick = (list: LabelItem[]) => list.map((i) => ({ kind: i.kind, slug: i.slug }));
      const res = await fetch(`${ADMIN_API}/settings/labels/items/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: labelId, add: pick(add), remove: pick(remove) }),
        signal: AbortSignal.timeout(90_000),
      });
      const reply = (await res.json()) as ApiBody<LabelItem[]>;
      if (reply.ok) {
        onChanged(reply.data!);
        onClose();
        return;
      }
      if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
      setError(reply.error.message);
    } catch {
      setError("Couldn't reach the server. Try again.");
    }
    setBusy(false);
  }

  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "tour", label: "Tours" },
    { id: "experience", label: "Experiences" },
    { id: "chosen", label: `Chosen (${chosen.size})` },
  ];

  return (
    <Dialog.Root open onOpenChange={(on) => (on || busy ? null : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-river-deep/50 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[71] flex h-[min(44rem,calc(100dvh-2rem))] w-[min(46rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-ink/10 bg-white shadow-[0_30px_80px_-30px_rgb(8_44_41/0.55)] outline-none"
        >
          <div className="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-3">
            <Dialog.Title className="font-display text-[1.1rem] font-semibold">Tours &amp; experiences labelled “{labelName}”</Dialog.Title>
            <Dialog.Close aria-label="Close" disabled={busy} className="grid size-9 place-items-center rounded-lg text-moss hover:bg-ink/6 hover:text-ink">
              <CrossIcon />
            </Dialog.Close>
          </div>

          <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1 overflow-x-auto scrollbar-none">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-[0.9rem] ${filter === tab.id ? "bg-river font-medium text-cloud" : "text-moss hover:bg-ink/5 hover:text-ink"}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label="Search tours and experiences"
              placeholder="Search by name"
              value={q}
              maxLength={100}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              className={`${inputClass()} h-10 text-[0.92rem] sm:w-64`}
            />
          </div>

          <ul className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
            {visible.length ? (
              visible.map((item) => {
                const on = chosen.has(keyOf(item));
                return (
                  <li key={keyOf(item)}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-fog/60">
                      <input type="checkbox" checked={on} onChange={() => toggle(item)} className="size-4 shrink-0 accent-river" />
                      <span className="min-w-0 flex-1 truncate text-[0.92rem]">{item.title}</span>
                      {item.draft ? <span className="shrink-0 rounded-full bg-ink/8 px-2 py-0.5 text-[0.72rem] text-moss">draft</span> : null}
                      <span className="shrink-0 rounded-full border border-ink/12 px-2 py-0.5 text-[0.72rem] text-moss">{KIND_LABEL[item.kind]}</span>
                    </label>
                  </li>
                );
              })
            ) : (
              <li className="px-2 py-6 text-center text-[0.9rem] text-moss">{filter === "chosen" ? "Nothing chosen yet." : "Nothing matches."}</li>
            )}
          </ul>

          <div className="flex flex-col gap-3 border-t border-ink/10 px-5 py-3">
            {error ? <p className={errorBox}>{error}</p> : null}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void save()} disabled={busy || !changes} className={primaryButton}>
                {busy ? <span aria-hidden="true" className={spinner} /> : null}
                {changes ? `Save (${add.length ? `+${add.length}` : ""}${add.length && remove.length ? " " : ""}${remove.length ? `−${remove.length}` : ""})` : "Save"}
              </button>
              <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
                Cancel
              </button>
              <p className="text-[0.82rem] text-moss sm:ml-auto">Saves to the tours and experiences straight away.</p>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
