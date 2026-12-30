import { placeAdded } from "@/content/sections/placement";
import { AddedSections } from "@/features/sections/components/added-sections";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import { homeSlots } from "../home-slots";

/** The sections added in one gap of the home page (Admin → Home page). */
export async function HomeAdded({ after, className }: { after: string; className?: string }) {
  const { added, pageRows } = await getHomeSettings();
  return <AddedSections placed={placeAdded(added, homeSlots(pageRows)).get(after) ?? []} className={className} />;
}
