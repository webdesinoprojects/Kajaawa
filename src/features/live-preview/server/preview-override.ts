import "server-only";
import { cache } from "react";
import type { TaxiPackage } from "@/content/cab-booking/schema";
import type { DestinationIndexSettings, HomeSettings, ToursIndexSettings } from "@/content/settings/schema";

/**
 * Unsaved data the live preview shows in place of the saved, for pages whose parts each read it
 * themselves (the home page's settings, the cab price list). One object per page request
 * (React `cache`): only the preview page that fills it sees it, never a visitor's page. Anything
 * under "use cache" runs in a scope of its own, so it can't reach the website's cached reads.
 */
export const previewOverrides = cache((): PreviewOverrides => ({}));

type PreviewOverrides = {
  home?: HomeSettings;
  toursIndex?: ToursIndexSettings;
  attractionsIndex?: DestinationIndexSettings;
  thingsIndex?: DestinationIndexSettings;
  /** A taxi package being edited, shown as if it were published. */
  taxiPackage?: TaxiPackage;
  /** How a cab page's search form opens (its unsaved "Cabs search form"); null = as on /cars/. */
  cabBox?: { slug: string; box: unknown };
};
