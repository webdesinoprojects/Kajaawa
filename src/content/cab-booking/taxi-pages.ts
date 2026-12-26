import type { BoxInitial } from "@/features/cab-booking/components/booking-box";

/**
 * How the booking box opens on the taxi pages carried over from the old site (the
 * "Our Taxi Service" links above the footer). Like a cab page's route, a link to one
 * of them lands on a box that already knows the place. A page that names one place
 * (Shillong Taxi Service) fills only that one, so the visitor adds where they go;
 * a page that names a trip (Guwahati to Shillong, Shillong airport) fills both ends.
 * Only until the page is saved with a search form of its own (Admin → Pages); renaming one of
 * these places in Cab inventory saves the page with the new name. They are the client's own names
 * in Cab fares (26 Dec 2026).
 */
const BOXES: Record<string, BoxInitial> = {
  // Hourly since 20 Dec 2026 (client request): Shillong Taxi Service is the hourly one.
  "/shillong-taxi/": { tab: "hourly", city: "Shillong" },
  "/shillong-airport-taxi/": { tab: "airport", dir: "from", from: "Shillong Airport", to: "Shillong City" },
  "/shillong-sightseeing-taxi/": { tab: "sightseeing", loc: "shillong" },
  // Guwahati to Shillong is the cab page /cars/guwahati-to-shillong-cabs/ since 19 Dec 2026: its route fills the box.
};

export const taxiPageBox = (path: string): BoxInitial | undefined => BOXES[path];
