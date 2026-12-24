"use client";

/**
 * The package buttons at the top of the tour editor's Itinerary and Stays sections (client
 * request, 18 Dec 2026: packages, itinerary and stays edited in three sections, not one
 * stacked card). Each package keeps its own day plan and stays; the buttons pick which one is
 * edited (PanelSwitcher).
 */
import { PanelSwitcher } from "@/features/admin-shell/components/panel-switcher";
import { getAt, useEditor, type Path } from "@/features/admin-shell/components/form-kit";
import { PREVIEW_PICK_EVENT } from "@/features/live-preview/live-preview";

type PackageLike = { id?: string; name?: string };

export function PackageSwitcher({
  what,
  count,
  children,
}: {
  /** "day plan", "stays": in "Editing the day plan of …". */
  what: string;
  /** A short count shown on each button after its number ("Package 2 · 3 days"), from that package. */
  count: (pkg: unknown) => string;
  children: (path: Path, index: number) => React.ReactNode;
}) {
  const { data } = useEditor();
  const packages = (getAt(data, ["packages"]) as PackageLike[] | undefined) ?? [];
  const items = packages.map((p, i) => ({ key: p.id || String(i), label: p.name?.trim() || `Package ${i + 1}`, note: packages.length > 1 ? `Package ${i + 1} · ${count(p)}` : count(p) }));
  return (
    <PanelSwitcher items={items} what={`the ${what} of`} empty="Add a package in Packages & prices first."
      // The live preview shows the same package.
      onPick={(i) => window.dispatchEvent(new CustomEvent(PREVIEW_PICK_EVENT, { detail: i }))}
    >
      {(_, i) => children(["packages", i], i)}
    </PanelSwitcher>
  );
}
