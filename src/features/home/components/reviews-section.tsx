import { HubReviews } from "@/features/destinations/components/hub-sections";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { getHomeReviews } from "../server/home-reviews";

/**
 * The home page's reviews band before "Why choose us" (client request, 19 Dec 2026): the
 * destination pages' band with every published review, and their average. Admin → Home
 * sets its title and can hide it; with no reviews it is left out.
 */
export async function ReviewsSection() {
  const [{ reviews: settings }, reviews] = await Promise.all([getHomeSettings(), getHomeReviews()]);
  if (!settings.show || !reviews.length) return null;
  const rating = Math.round((reviews.reduce((n, r) => n + r.rating, 0) / reviews.length) * 10) / 10;
  return <HubReviews name="Kajaawa" rating={rating} reviewCount={reviews.length} reviews={reviews} title={settings.title} />;
}
