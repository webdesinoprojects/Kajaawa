import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { BookingBox } from "./booking-box";

/** The booking box with its fares, places and rules from the database. Server component. */
export async function SiteBookingBox(props: Omit<React.ComponentProps<typeof BookingBox>, "config">) {
  const fares = await getCabFares();
  return <BookingBox config={fares.boxConfig()} {...props} />;
}
