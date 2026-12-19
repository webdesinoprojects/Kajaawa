import { WhyChoose } from "@/features/destinations/components/hub-sections";
import { getHomeSettings } from "@/features/settings/server/settings.service";

/** "Why choose us" above Our Cab Services, the same section the destination pages show; set in Admin → Home. */
export async function WhyChooseSection() {
  const { why } = await getHomeSettings();
  return <WhyChoose id="why" why={why.reasons} title={why.title} />;
}
