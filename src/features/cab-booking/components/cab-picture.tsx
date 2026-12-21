import type { Vehicle } from "@/content/cab-booking/schema";
import { CarArt } from "./car-art";

/**
 * A cab type's picture on every cab card: its photo from Admin → Cab fares → Cab types → Photo,
 * whole and on the card's own grey (client request, 20 Dec 2026: like MakeMyTrip's car photos),
 * or the drawn outline while it has none.
 */
export function CabPicture({ vehicle, className = "" }: { vehicle: Pick<Vehicle, "shape" | "image" | "category">; className?: string }) {
  return (
    <span className={`relative grid place-items-center ${className}`}>
      {vehicle.image ? (
        // Fills the box (whatever its size), the whole photo showing.
        // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded cab photos, any size
        <img src={vehicle.image} alt={vehicle.category} loading="lazy" decoding="async" className="absolute inset-0 size-full object-contain" />
      ) : (
        <CarArt shape={vehicle.shape} className="w-full" />
      )}
    </span>
  );
}
