"use client";

import { createContext, use, useState } from "react";

/**
 * The place under the desktop price ticket where the package picker puts Group size (client
 * request, 28 Dec 2026). Shared through context, not found by id: a page left behind stays in
 * the document, hidden, with a slot of its own.
 */
const SlotContext = createContext<{ slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void } | null>(null);

/** Wraps the ticket and the package picker of one page. */
export function TicketColumn({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return <SlotContext value={{ slot, setSlot }}>{children}</SlotContext>;
}

/** The place under the ticket; null on the server and until the page has started up. */
export const useTicketSlot = () => use(SlotContext)?.slot ?? null;

/**
 * Desktop only: keeps its children (the price ticket) pinned in a right-hand
 * column while the visitor scrolls the whole page. It sits in an overlay that is
 * as tall as the content, on the same 12-column grid as the page.
 * The ticket is always whole; Group size opens in the room under it, clear of the call /
 * WhatsApp buttons. On a short screen the ticket is one line meanwhile (price-ticket.tsx); the
 * button at the bottom of the screen still books.
 */
export function StickyTicket({ children }: { children: React.ReactNode }) {
  const setSlot = use(SlotContext)?.setSlot;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 hidden lg:block">
      <div className="wrap grid h-full grid-cols-12 gap-10">
        <div className="col-span-5 col-start-8">
          <div className="pointer-events-auto group/column sticky top-48 flex max-h-[calc(100svh-18rem)] flex-col gap-3 [@media(max-height:820px)]:top-40 [@media(max-height:820px)]:max-h-[calc(100svh-16rem)]">
            <div className="shrink-0">{children}</div>
            <div ref={setSlot} data-group-size="" className="flex min-h-0 flex-col empty:hidden" />
          </div>
        </div>
      </div>
    </div>
  );
}
