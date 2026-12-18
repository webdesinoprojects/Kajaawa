import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/** <ADMIN_BASE>/experiences/: experiences are in Admin → Tours since 18 Dec 2026, under the Experiences filter. */
export default function ExperiencesPage(): never {
  redirect(`${ADMIN_PATHS.tours}?type=experience`);
}
