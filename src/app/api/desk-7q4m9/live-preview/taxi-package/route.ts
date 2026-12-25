import { issueFields, packageSlugSchema, taxiPackageSchema } from "@/features/cab-booking/cab-fares-admin.schema";
import { previewRoute } from "@/features/live-preview/server/preview-route";

/** POST { id, data }: a taxi package's unsaved data for its live preview. Needs cab_fares:view. */
export const POST = previewRoute("taxi-package", "cab_fares:view", (raw) => {
  const parsed = taxiPackageSchema.extend(packageSlugSchema.shape).safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, fields: issueFields(parsed.error) };
});
