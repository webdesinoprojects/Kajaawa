import { redirect } from "next/navigation";
import { ADMIN_PATHS } from "@/config/admin";

/** <ADMIN_BASE>/cab-fares/: the routes tab (each screen checks access itself). */
export default function CabFaresPage() {
  redirect(`${ADMIN_PATHS.cabFares}routes/`);
}
