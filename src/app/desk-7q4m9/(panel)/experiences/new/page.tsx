import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/** <ADMIN_BASE>/experiences/new/: an experience is added in Admin → Tours since 18 Dec 2026. */
export default function NewExperiencePage(): never {
  redirect(`${ADMIN_PATHS.tours}new/?type=experience`);
}
