"use client";

/**
 * Pieces for picking a date or time comfortably on a phone: a bottom sheet with big,
 * thumb-sized targets instead of a small floating popover. Tablet and desktop keep their
 * popovers; only the phone gets this (`useIsPhone`).
 */
import * as Dialog from "@radix-ui/react-dialog";
import { useSyncExternalStore } from "react";
import { DayPicker } from "react-day-picker";
import { ArrowLeftIcon, ArrowRightIcon, CrossIcon } from "./icons";
import { useBackToClose } from "./use-back-to-close";

const QUERY = "(max-width: 639px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** True on a phone-sized screen (false while rendering on the server). */
export const useIsPhone = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );

/** A bottom sheet over everything (including other drawers), closed by Back, Esc, the cross or a tap outside. */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useBackToClose(open, () => onOpenChange(false));
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-river-deep/55 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.25s_var(--ease-out-expo)]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-x-0 bottom-0 z-[81] flex max-h-[90dvh] flex-col rounded-t-3xl bg-cloud text-ink shadow-[0_-20px_60px_-20px_rgb(8_44_41/0.5)] focus:outline-none motion-safe:animate-[sheet-up_0.4s_var(--ease-out-expo)]"
        >
          <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ink/15" />
          <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-2">
            <Dialog.Title className="font-display text-[1.2rem] font-bold tracking-[-0.02em]">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-ink/8 active:bg-ink active:text-fog">
              <CrossIcon />
            </Dialog.Close>
          </div>
          <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">{children}</div>
          {footer ? <div className="border-t border-ink/10 bg-fog px-4 pt-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}>{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const CLASSES = {
  root: "relative w-full font-sans",
  months: "flex flex-col",
  month: "flex flex-col gap-3",
  month_caption: "flex h-11 items-center px-1",
  caption_label: "font-display text-[1.15rem] font-semibold",
  nav: "absolute top-0 right-0 flex gap-2",
  button_previous: "grid size-11 cursor-pointer place-items-center rounded-full bg-ink/6 active:bg-ink/15 disabled:opacity-25",
  button_next: "grid size-11 cursor-pointer place-items-center rounded-full bg-ink/6 active:bg-ink/15 disabled:opacity-25",
  month_grid: "w-full border-collapse",
  weekdays: "grid grid-cols-7",
  weekday: "label pb-2 text-center text-moss",
  week: "grid grid-cols-7 gap-y-1",
  day: "p-0 text-center",
  day_button: "mx-auto grid size-11 cursor-pointer place-items-center rounded-full font-mono text-[1rem] tabular-nums transition-colors active:bg-ink/12",
  today: "[&>button]:ring-1 [&>button]:ring-river",
  selected: "[&>button]:bg-mandarin [&>button]:font-semibold [&>button]:text-ink [&>button]:active:bg-mandarin",
  disabled: "[&>button]:pointer-events-none [&>button]:opacity-25",
  outside: "invisible",
};

/** A full-width month calendar with 44px day buttons. `from` / `to` are the first and last pickable days. */
export function PhoneCalendar({ selected, onSelect, from, to, isOff }: { selected: Date | undefined; onSelect: (d: Date) => void; from: Date; to: Date; /** Other days that can't be picked (sold out). */ isOff?: (d: Date) => boolean }) {
  return (
    <DayPicker
      mode="single"
      selected={selected}
      onSelect={(d) => d && onSelect(d)}
      disabled={[{ before: from }, { after: to }, ...(isOff ? [isOff] : [])]}
      startMonth={from}
      endMonth={to}
      defaultMonth={selected ?? from}
      weekStartsOn={0}
      showOutsideDays={false}
      components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ArrowLeftIcon /> : <ArrowRightIcon />) }}
      classNames={CLASSES}
    />
  );
}

/** The sheet's big confirm button. */
export function SheetButton({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full cursor-pointer rounded-xl bg-mandarin py-3.5 font-display font-semibold text-ink transition-[scale,filter] duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
